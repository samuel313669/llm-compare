import * as THREE from '../vendor/three.module.min.js';
import { createCelMaterial, addInkEdges, addSilhouetteOutline } from '../materials/toonShader.js';
import {
  seededRng,
  createStoneLantern,
  createShimenawa,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry
} from '../utils/geomHelpers.js';

function buildCurvedShrineRoof(width, depth, rise, mat, darkTrimMat) {
  const g = new THREE.Group();
  // Build two curved roof slopes (left/right or front/back) using subdivided curved planes
  const segX = 12;
  const segZ = 10;
  const geom = new THREE.BufferGeometry();
  const positions = [];
  const indices = [];
  for (let ix = 0; ix <= segX; ix++) {
    const ux = ix / segX;
    const x = (ux - 0.5) * width;
    // Slight upward flare at gable corners
    const cornerFlare = Math.pow(Math.abs(ux - 0.5) * 2, 2.4) * 0.14;
    for (let iz = 0; iz <= segZ; iz++) {
      const uz = iz / segZ;
      const z = (uz - 0.5) * depth;
      const distRidge = Math.abs(uz - 0.5) * 2; // 0 at ridge, 1 at eave
      // Graceful concave Japanese shrine roof curve (sori)
      const curveY = rise * Math.pow(1.0 - distRidge, 1.38) + cornerFlare * (1.0 - distRidge * 0.4);
      positions.push(x, curveY, z);
    }
  }
  const stride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * stride + iz;
      const b = (ix + 1) * stride + iz;
      indices.push(a, a + 1, b);
      indices.push(a + 1, b + 1, b);
    }
  }
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const roofTop = new THREE.Mesh(geom, mat);
  roofTop.castShadow = true;
  roofTop.receiveShadow = true;
  addSilhouetteOutline(roofTop, { thickness: 0.014 });
  g.add(roofTop);

  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.14, 0.16), darkTrimMat);
  ridgeBeam.position.y = rise + 0.06;
  addInkEdges(ridgeBeam, { opacity: 0.4 });
  g.add(ridgeBeam);
  return g;
}

export function buildShrineArea(textures, sharedMats, swayItems) {
  const rng = seededRng(7509);
  const group = new THREE.Group();
  group.name = 'ShrineArea';

  const vermilionMat = createCelMaterial({
    map: textures.vermilionLacquer,
    color: 0xe64d32,
    rimStrength: 0.32
  });
  const blackBaseMat = createCelMaterial({ color: 0x232228, specularStrength: 0.3 });
  const darkWood = sharedMats.darkWood;
  const hinokiWood = createCelMaterial({ map: textures.woodPlank, color: 0xb68856, rimStrength: 0.22 });
  const shrineRoofMat = createCelMaterial({
    color: 0x454852,
    specularStrength: 0.38,
    rimStrength: 0.28
  });
  const strawMat = createCelMaterial({ color: 0xdab96b, rimStrength: 0.25 });
  const whitePaperMat = createCelMaterial({
    color: 0xfbf8f0,
    translucency: 0.55,
    side: THREE.DoubleSide
  });
  const brassMat = sharedMats.brass;
  const stoneMat = sharedMats.stone;
  const mossMat = sharedMats.moss;
  const HIGH_Y = 2.66;

  // =========================================================================
  // 9.1 TORII, SHRINE-NAME PILLAR & 14-STEP CONCAVE STONE STAIRWAY (X = +7.8)
  // =========================================================================
  const torii = new THREE.Group();
  torii.position.set(7.8, 0.0, 9.8);

  const colSpan = 2.65;
  [-colSpan * 0.5, colSpan * 0.5].forEach((cx, idx) => {
    // Black nemaki base sleeves (柱脚是黑色)
    const nemaki = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.72, 14), blackBaseMat);
    nemaki.position.set(cx, 0.36, 0);
    nemaki.castShadow = true;
    addSilhouetteOutline(nemaki, { thickness: 0.012 });
    // Slightly inward-leaning vermilion hashira columns
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.19, 3.85, 14), vermilionMat);
    col.position.set(cx * 0.97, 2.02, 0);
    col.rotation.z = idx === 0 ? -0.025 : 0.025;
    col.castShadow = true;
    addSilhouetteOutline(col, { thickness: 0.014 });
    torii.add(nemaki, col);
  });

  // Lower Nuki tie beam + wedges
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.20, 0.16), vermilionMat);
  nuki.position.y = 3.16;
  nuki.castShadow = true;
  addInkEdges(nuki, { opacity: 0.35 });

  // Upper Shimaki & Curved Kasagi top lintel with dark cap
  const kasagiCurve = new THREE.Group();
  kasagiCurve.position.y = 3.96;
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.18, 0.24), vermilionMat);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.18, 0.30), vermilionMat);
  kasagi.position.y = 0.16;
  // Upturned wing tips of Kasagi
  [-2.14, 2.14].forEach((wx, idx) => {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 0.30), vermilionMat);
    tip.position.set(wx, 0.21, 0);
    tip.rotation.z = idx === 0 ? -0.18 : 0.18;
    kasagiCurve.add(tip);
  });
  const kasagiTopCap = new THREE.Mesh(new THREE.BoxGeometry(4.38, 0.06, 0.33), blackBaseMat);
  kasagiTopCap.position.y = 0.27;
  const gakuzuka = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.16), vermilionMat);
  gakuzuka.position.y = -0.40;
  kasagiCurve.add(shimaki, kasagi, kasagiTopCap, gakuzuka);
  torii.add(nuki, kasagiCurve);

  // Framed Shrine Name Plaque ("秋星社" 匾额) + Shimenawa under crossbeam
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.66, 0.07),
    createCelMaterial({ map: textures.toriiPlaque, color: 0xffffff })
  );
  plaque.position.set(0, 3.56, 0.11);
  plaque.rotation.x = 0.08;
  addInkEdges(plaque, { opacity: 0.45 });
  torii.add(plaque);

  const toriiShimenawa = createShimenawa({
    width: 2.52,
    sag: 0.14,
    thickness: 0.068,
    shideCount: 4,
    strawMat,
    paperMat: whitePaperMat,
    swayItems
  });
  toriiShimenawa.position.set(0, 3.06, 0.12);
  torii.add(toriiShimenawa);
  group.add(torii);

  // Shrine-Name Carved Stone Pillar beside Torii (鸟居旁立着一根刻有社名的石柱)
  const namePillar = new THREE.Group();
  namePillar.position.set(9.62, 0.0, 10.15);
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.48), stoneMat);
  pBase.position.y = 0.11;
  const pShaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.76, 0.32), stoneMat);
  pShaft.position.y = 1.08;
  pShaft.castShadow = true;
  addInkEdges(pShaft, { opacity: 0.38 });
  const pInscr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.20, 1.15),
    createCelMaterial({ map: textures.toriiPlaque, color: 0xd0d4dc })
  );
  pInscr.position.set(0, 1.12, 0.165);
  namePillar.add(pBase, pShaft, pInscr);
  group.add(namePillar);

  // 14-Step Mossy Worn Concave Stone Stairway (9.1 石阶中间被踩得微微凹陷，边缘长着苔，台阶上铺着落叶)
  // Ascends from Z = +3.2 (Y = 0.04) to Z = -4.35 (Y = 2.66) along X = +7.8
  const stepCount = 14;
  const stepMapleGeom = createMapleLeafGeometry(0.38);
  const stepGinkgoGeom = createGinkgoLeafGeometry(0.36);
  const redLeafM = createCelMaterial({ color: 0xdc492a, side: THREE.DoubleSide });
  const goldLeafM = createCelMaterial({ color: 0xf2bc32, side: THREE.DoubleSide });

  for (let s = 0; s < stepCount; s++) {
    const t = s / stepCount;
    const sz = 3.2 - s * 0.54;
    const sy = 0.10 + t * (HIGH_Y - 0.10);
    const treadGeom = new THREE.BoxGeometry(2.68, 0.22, 0.58, 10, 1, 2);
    const pos = treadGeom.attributes.position;
    // Carve gentle worn dip in the center of each step tread!
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        const nx = pos.getX(i) / 1.34;
        const dip = (1.0 - nx * nx) * 0.045;
        pos.setY(i, pos.getY(i) - Math.max(dip, 0));
      }
    }
    treadGeom.computeVertexNormals();
    const stepMesh = new THREE.Mesh(treadGeom, stoneMat);
    stepMesh.position.set(7.8, sy, sz);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    addInkEdges(stepMesh, { threshold: 40, opacity: 0.28 });
    group.add(stepMesh);

    // Moss cushions along left & right step edges
    [-1.22, 1.22].forEach((mx) => {
      if ((s + (mx > 0 ? 1 : 0)) % 2 === 0) {
        const mPad = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), mossMat);
        mPad.scale.set(0.9, 0.3, 1.4);
        mPad.position.set(7.8 + mx, sy + 0.11, sz);
        group.add(mPad);
      }
    });

    // Scattered leaves on steps
    for (let lf = 0; lf < 2; lf++) {
      const isM = (s + lf) % 2 === 0;
      const leaf = new THREE.Mesh(isM ? stepMapleGeom : stepGinkgoGeom, isM ? redLeafM : goldLeafM);
      leaf.position.set(7.8 + (rng() - 0.5) * 2.1, sy + 0.105, sz + (rng() - 0.5) * 0.35);
      leaf.rotation.set(-Math.PI / 2, 0, rng() * Math.PI * 2);
      group.add(leaf);
    }
  }

  // Stone Cheek Walls flanking the stairway + 3 Pairs of Kasuga Stone Lanterns
  [-1.48, 1.48].forEach((dx) => {
    for (let k = 0; k < 3; k++) {
      const lz = 2.6 - k * 2.75;
      const ly = k === 0 ? 0.18 : k === 1 ? 1.16 : 2.12;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, ly + 0.12, 0.56), stoneMat);
      plinth.position.set(7.8 + dx * 1.14, (ly + 0.12) * 0.5, lz);
      group.add(plinth);
      const lantern = createStoneLantern('kasuga', sharedMats);
      lantern.position.set(7.8 + dx * 1.14, ly + 0.12, lz);
      // Add fallen leaf on top of stone lantern
      const topLeaf = new THREE.Mesh(stepMapleGeom, redLeafM);
      topLeaf.position.set(-0.08, 1.36, 0.06);
      topLeaf.rotation.set(-Math.PI / 2 + 0.3, 0, 0.8);
      lantern.add(topLeaf);
      group.add(lantern);
    }
  });

  // Overhead String of Paper Chōchin Lanterns across the Sandō Stairway (9.1 参道上方横拉着一串纸提灯)
  const chochinZ = 0.65;
  [-1.95, 1.95].forEach((dx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.3, 8), darkWood);
    pole.position.set(7.8 + dx, 2.35, chochinZ);
    pole.castShadow = true;
    group.add(pole);
  });
  const catenaryPts = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    catenaryPts.push(new THREE.Vector3(7.8 + (u - 0.5) * 3.9, 3.85 - Math.sin(u * Math.PI) * 0.28, chochinZ));
  }
  const cordCurve = new THREE.CatmullRomCurve3(catenaryPts);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 16, 0.012, 5, false), blackBaseMat));

  const chochinRedGlow = createCelMaterial({
    color: 0xfbe8cc,
    emissive: 0xffa854,
    emissiveIntensity: 0.48
  });
  for (let c = 1; c <= 5; c++) {
    const pt = cordCurve.getPoint(c / 6);
    const lanPivot = new THREE.Group();
    lanPivot.position.copy(pt);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), chochinRedGlow);
    body.scale.y = 1.32;
    body.position.y = -0.18;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.05, 12), vermilionMat);
    band.position.y = -0.18;
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 10), blackBaseMat);
    capT.position.y = -0.02;
    const capB = capT.clone();
    capB.position.y = -0.34;
    lanPivot.add(body, band, capT, capB);
    group.add(lanPivot);
    swayItems.push({ obj: lanPivot, kind: 'chochin', phase: c * 0.75, amp: 0.18 });
  }

  // =========================================================================
  // 9.2 CHŌZUYA WATER PAVILION (手水舍: 竹管出水、木勺、漂满花朵与红叶、溢水入溪)
  // =========================================================================
  const chozu = new THREE.Group();
  chozu.position.set(4.35, HIGH_Y, -5.45);

  for (const px of [-0.76, 0.76]) {
    for (const pz of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 1.72, 8), hinokiWood);
      post.position.set(px, 0.86, pz);
      post.castShadow = true;
      chozu.add(post);
    }
  }
  const chozuRoof = buildCurvedShrineRoof(2.15, 1.72, 0.56, shrineRoofMat, darkWood);
  chozuRoof.position.y = 1.70;
  chozu.add(chozuRoof);

  // Stone Water Basin (石水盆) + Hana-chōzu Floating Flowers & Maple Leaves
  const basinOuter = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 0.74), stoneMat);
  basinOuter.position.y = 0.28;
  basinOuter.castShadow = true;
  addInkEdges(basinOuter, { opacity: 0.35 });
  const basinMoss = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.77), mossMat);
  basinMoss.position.y = 0.06;
  const basinWater = new THREE.Mesh(
    new THREE.PlaneGeometry(0.94, 0.56),
    createCelMaterial({ color: 0x5cc5df, specularStrength: 0.75 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.y = 0.565;
  chozu.add(basinOuter, basinMoss, basinWater);

  // Bamboo Water Spout + Clear Falling Water Stream + Row of Wooden Ladles
  const bambooMat = createCelMaterial({ color: 0x6c9646, rimStrength: 0.25 });
  const uprightBamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.86, 8), bambooMat);
  uprightBamboo.position.set(-0.38, 0.43, -0.22);
  const spoutBamboo = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 8), bambooMat);
  spoutBamboo.position.set(-0.22, 0.78, -0.10);
  spoutBamboo.rotation.z = -1.25;
  spoutBamboo.rotation.y = -0.35;
  const pourStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.020, 0.24, 8),
    createCelMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.78 })
  );
  pourStream.position.set(-0.04, 0.65, -0.04);
  chozu.add(uprightBamboo, spoutBamboo, pourStream);

  // Row of 3 Wooden Ladles (盆沿摆着一排木勺)
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.76, 6), bambooMat);
  rackBar.rotation.x = Math.PI / 2;
  rackBar.position.set(0.36, 0.58, 0);
  chozu.add(rackBar);
  for (let l = -1; l <= 1; l++) {
    const ladleCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.045, 8), hinokiWood);
    ladleCup.position.set(0.28, 0.60, l * 0.16);
    const ladleStick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.28, 5), hinokiWood);
    ladleStick.rotation.z = Math.PI / 2;
    ladleStick.position.set(0.42, 0.60, l * 0.16);
    chozu.add(ladleCup, ladleStick);
  }

  // Hana-chōzu Floating Flowers & Red Maple Leaves filling the water surface! (9.2 水面上漂着满满的花朵和红叶)
  const flowerCols = [0xe85a4f, 0xf7a24b, 0xf2bc33, 0x8772d8, 0xfaeef2, 0xd84327];
  for (let f = 0; f < 22; f++) {
    const fx = -0.40 + rng() * 0.65;
    const fz = -0.22 + rng() * 0.44;
    if (f % 4 === 0) {
      const ml = new THREE.Mesh(stepMapleGeom, redLeafM);
      ml.scale.setScalar(0.65);
      ml.rotation.set(-Math.PI / 2, 0, rng() * 6.28);
      ml.position.set(fx, 0.572, fz);
      chozu.add(ml);
    } else {
      const blossom = new THREE.Mesh(
        new THREE.SphereGeometry(0.038 + rng() * 0.015, 7, 6),
        createCelMaterial({ color: flowerCols[f % flowerCols.length] })
      );
      blossom.scale.y = 0.45;
      blossom.position.set(fx, 0.575, fz);
      chozu.add(blossom);
    }
  }

  // Overflowing Water Channel leading from Chōzuya to the High-Terrace Waterfall Lip at (2.8, -4.2)! (9.2 & 2.4)
  const overflowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.0, HIGH_Y + 0.04, -5.15),
    new THREE.Vector3(3.35, HIGH_Y + 0.03, -4.72),
    new THREE.Vector3(2.80, HIGH_Y + 0.02, -4.18)
  ]);
  const overflowRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(overflowCurve, 14, 0.09, 6, false),
    createCelMaterial({ color: 0x62c7e0, specularStrength: 0.7 })
  );
  overflowRibbon.scale.y = 0.25;
  overflowRibbon.position.y = HIGH_Y * 0.75;
  group.add(chozu, overflowRibbon);

  // =========================================================================
  // 9.3 SHRINE HONDEN, KOMAINU, EMA RACK, OMIKUJI & SAKE BARRELS (X = +7.8, Z = -8.65)
  // =========================================================================
  const honden = new THREE.Group();
  honden.position.set(7.8, HIGH_Y, -8.65);

  // Stone foundation & raised wooden veranda
  const hPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.36, 2.65), stoneMat);
  hPlinth.position.y = 0.18;
  hPlinth.castShadow = true;
  addInkEdges(hPlinth, { opacity: 0.35 });
  const hVeranda = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.10, 2.76), hinokiWood);
  hVeranda.position.y = 0.41;
  addInkEdges(hVeranda, { opacity: 0.35 });
  // Front wooden steps up to offering box
  for (let st = 0; st < 3; st++) {
    const hs = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.24), hinokiWood);
    hs.position.set(0, 0.10 + st * 0.12, 1.82 - st * 0.22);
    honden.add(hs);
  }
  honden.add(hPlinth, hVeranda);

  // Sanctuary Walls (left, right, back) + Warm Interior with Sacred Mirror, Gohei & Offerings!
  const wallH = 1.62;
  const hBack = new THREE.Mesh(new THREE.BoxGeometry(2.56, wallH, 0.12), hinokiWood);
  hBack.position.set(0, 0.46 + wallH * 0.5, -0.96);
  const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, 1.92), hinokiWood);
  hLeft.position.set(-1.24, 0.46 + wallH * 0.5, 0);
  const hRight = hLeft.clone();
  hRight.position.x = 1.24;
  // Front outer wall panels flanking the half-open lattice doors
  const hFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.68, wallH, 0.10), hinokiWood);
  hFrontL.position.set(-0.92, 0.46 + wallH * 0.5, 0.94);
  const hFrontR = hFrontL.clone();
  hFrontR.position.x = 0.92;
  honden.add(hBack, hLeft, hRight, hFrontL, hFrontR);

  // Half-Open Lattice Doors (格子门半开: slid apart leaving a 0.68w view right into the inner sanctum!)
  [-0.46, 0.46].forEach((dx) => {
    const lDoor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.46, 0.06), darkWood);
    lDoor.position.set(dx, 0.46 + 0.73, 0.92);
    addInkEdges(lDoor, { opacity: 0.45 });
    honden.add(lDoor);
  });

  // Inner Sanctuary Altar: Gleaming Round Sacred Mirror (神镜), White Gohei (御币) & Offerings (供品)
  const altar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 0.52), hinokiWood);
  altar.position.set(0, 0.70, -0.45);
  const mirrorStand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), darkWood);
  mirrorStand.position.set(0, 1.02, -0.48);
  const sacredMirror = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24),
    createCelMaterial({
      color: 0xfff5d4,
      emissive: 0xffe09c,
      emissiveIntensity: 0.42,
      specularStrength: 0.95,
      shininess: 80
    })
  );
  sacredMirror.rotation.x = Math.PI / 2;
  sacredMirror.position.set(0, 1.24, -0.46);
  // Gohei flanking mirror
  [-0.36, 0.36].forEach((gx) => {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), hinokiWood);
    wand.position.set(gx, 1.15, -0.42);
    const goheiPaper = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 4), whitePaperMat);
    goheiPaper.position.set(gx, 1.26, -0.40);
    honden.add(wand, goheiPaper);
  });
  // Sanbo tray with Kagami-mochi & Mikan orange offering
  const mochi1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), whitePaperMat);
  mochi1.scale.y = 0.55;
  mochi1.position.set(0, 0.98, -0.25);
  const mochi2 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), whitePaperMat);
  mochi2.scale.y = 0.55;
  mochi2.position.set(0, 1.04, -0.25);
  const topOrange = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), createCelMaterial({ color: 0xf27d22 }));
  topOrange.position.set(0, 1.09, -0.25);
  const sanctumGlow = new THREE.PointLight(0xffcf87, 0.75, 2.8);
  sanctumGlow.position.set(0, 1.4, -0.25);
  honden.add(altar, mirrorStand, sacredMirror, mochi1, mochi2, topOrange, sanctumGlow);

  // Curved Shrine Roof + Crossed Chigi (千木) & Katsuogi (鲣木) on Ridge! (9.3 屋顶有弧度，屋脊两端交叉着千木)
  const hRoof = buildCurvedShrineRoof(3.95, 3.35, 1.18, shrineRoofMat, darkWood);
  hRoof.position.y = 2.04;
  honden.add(hRoof);

  // Crossed Chigi horns at both ends of ridge
  [-1.72, 1.72].forEach((cx) => {
    const chigi1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.11), hinokiWood);
    chigi1.position.set(cx, 3.42, 0.12);
    chigi1.rotation.x = 0.48;
    const chigi2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.11), hinokiWood);
    chigi2.position.set(cx, 3.42, -0.12);
    chigi2.rotation.x = -0.48;
    honden.add(chigi1, chigi2);
  });
  // 4 Katsuogi logs across ridge
  for (let k = -1.5; k <= 1.5; k += 1.0) {
    const kat = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.46, 10), hinokiWood);
    kat.rotation.x = Math.PI / 2;
    kat.position.set(k * 0.75, 3.32, 0);
    honden.add(kat);
  }

  // Thick Front Shimenawa + White Shide, Brass Suzu Bell, Braided Tri-Color Bell Rope & Saisen-bako Offering Box!
  const hShimenawa = createShimenawa({
    width: 2.48,
    sag: 0.16,
    thickness: 0.095,
    shideCount: 5,
    strawMat,
    paperMat: whitePaperMat,
    swayItems
  });
  hShimenawa.position.set(0, 1.94, 1.24);
  honden.add(hShimenawa);

  const suzuBell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), brassMat);
  suzuBell.position.set(0, 1.82, 1.32);
  addSilhouetteOutline(suzuBell, { thickness: 0.009 });
  const bellRopePivot = new THREE.Group();
  bellRopePivot.position.set(0, 1.70, 1.32);
  // Tri-color red/white/gold braided bell rope segments
  const ropeCols = [0xd6452b, 0xf5efe4, 0xdfb24c];
  for (let r = 0; r < 9; r++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.12, 8),
      createCelMaterial({ color: ropeCols[r % 3] })
    );
    seg.position.y = -0.06 - r * 0.115;
    bellRopePivot.add(seg);
  }
  swayItems.push({ obj: bellRopePivot, kind: 'bellrope', phase: 0.2, amp: 0.09 });

  const saisenBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.54), darkWood);
  saisenBox.position.set(0, 0.68, 1.24);
  addInkEdges(saisenBox, { opacity: 0.4 });
  honden.add(suzuBell, bellRopePivot, saisenBox);

  group.add(honden);

  // Pair of Sculpted Komainu Guardian Lion-Dogs with Mossy Bases (9.3 殿前一对狛犬分立两侧，脚下长着苔)
  [-1.38, 1.38].forEach((kx, idx) => {
    const koma = new THREE.Group();
    koma.position.set(7.8 + kx, HIGH_Y, -6.72);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.64), stoneMat);
    ped.position.y = 0.18;
    ped.castShadow = true;
    const pedMoss = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.68), mossMat);
    pedMoss.position.y = 0.04;
    // Seated lion-dog torso, proud chest, mane curls, head & curled tail
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.42, 10), stoneMat);
    chest.position.set(0, 0.54, 0.06);
    chest.rotation.x = -0.22;
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), stoneMat);
    haunch.position.set(0, 0.48, -0.10);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.24), stoneMat);
    head.position.set(0, 0.80, 0.12);
    head.rotation.y = idx === 0 ? 0.28 : -0.28; // facing slightly inward toward Sando!
    addSilhouetteOutline(head, { thickness: 0.011 });
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 7), stoneMat);
    tail.position.set(0, 0.62, -0.24);
    tail.rotation.x = -0.35;
    koma.add(ped, pedMoss, chest, haunch, head, tail);
    group.add(koma);
  });

  // Wooden Ema Rack Hung with Star-Painted Ema Plaques (9.3 挂满绘马的木架，有的绘马上画着星星和小画)
  const emaRack = new THREE.Group();
  emaRack.position.set(5.42, HIGH_Y, -8.15);
  emaRack.rotation.y = 0.38;
  for (const px of [-0.72, 0.72]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.56, 0.08), darkWood);
    post.position.set(px, 0.78, 0);
    post.castShadow = true;
    emaRack.add(post);
  }
  const emaRoof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.09, 0.36), shrineRoofMat);
  emaRoof.position.y = 1.58;
  emaRack.add(emaRoof);

  const emaMat = createCelMaterial({ map: textures.emaStar, color: 0xffffff });
  for (let row = 0; row < 3; row++) {
    const ry = 0.62 + row * 0.34;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.035, 0.035), hinokiWood);
    bar.position.y = ry;
    emaRack.add(bar);
    for (let col = 0; col < 6; col++) {
      const emaPivot = new THREE.Group();
      emaPivot.position.set(-0.55 + col * 0.22, ry - 0.02, 0.02);
      const plaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.02), emaMat);
      plaqueMesh.position.y = -0.08;
      emaPivot.add(plaqueMesh);
      emaRack.add(emaPivot);
      swayItems.push({ obj: emaPivot, kind: 'ema', phase: row * 1.4 + col * 0.6, amp: 0.24 });
    }
  }
  group.add(emaRack);

  // Tied White Omikuji Paper Fortunes Stand (另一侧的绳子上系满白色的神签)
  const omiStand = new THREE.Group();
  omiStand.position.set(9.82, HIGH_Y, -7.65);
  omiStand.rotation.y = -0.32;
  for (const px of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.38, 0.07), hinokiWood);
    post.position.set(px, 0.69, 0);
    omiStand.add(post);
  }
  for (let row = 0; row < 3; row++) {
    const ry = 0.52 + row * 0.34;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.22, 5), strawMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.y = ry;
    omiStand.add(rope);
    for (let k = 0; k < 11; k++) {
      const slip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.085, 0.02), whitePaperMat);
      slip.position.set(-0.50 + k * 0.10, ry, 0);
      slip.rotation.z = (rng() - 0.5) * 0.45;
      slip.rotation.x = (rng() - 0.5) * 0.45;
      omiStand.add(slip);
    }
  }
  group.add(omiStand);

  // Stacked Decorative Sake Barrels (奉纳的酒樽，樽上画着彩色的纹样)
  const barrelStack = new THREE.Group();
  barrelStack.position.set(5.65, HIGH_Y, -9.85);
  barrelStack.rotation.y = 0.15;
  const barrelMat = createCelMaterial({ map: textures.sakeBarrel, color: 0xffffff });
  const barrelStand = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.52), darkWood);
  barrelStand.position.y = 0.06;
  barrelStack.add(barrelStand);
  // Bottom row of 3, middle row of 2, top barrel 1
  const barrelCoords = [
    [-0.46, 0.34],
    [0, 0.34],
    [0.46, 0.34],
    [-0.23, 0.78],
    [0.23, 0.78],
    [0, 1.22]
  ];
  for (const [bx, by] of barrelCoords) {
    const bMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.20, 0.44, 16), barrelMat);
    bMesh.position.set(bx, by, 0);
    bMesh.rotation.y = Math.PI * 0.5;
    bMesh.castShadow = true;
    addSilhouetteOutline(bMesh, { thickness: 0.01 });
    barrelStack.add(bMesh);
  }
  group.add(barrelStack);

  // =========================================================================
  // 9.4 INARI SUB-SHRINE (稻荷小祠: 一排小朱红鸟居、红小旗、红围兜狐像、白瓷小狐狸与酒杯)
  // =========================================================================
  const inariGroup = new THREE.Group();
  // Branch path of 5 miniature vermilion torii gates leading from (9.55, -7.05) -> (10.75, -9.85)
  const miniToriiCount = 5;
  for (let i = 0; i < miniToriiCount; i++) {
    const u = i / (miniToriiCount - 1);
    const tx = THREE.MathUtils.lerp(9.62, 10.68, u);
    const tz = THREE.MathUtils.lerp(-7.15, -9.55, u);

    // Stepping stone beneath each mini torii
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.05, 8), stoneMat);
    st.position.set(tx, HIGH_Y + 0.03, tz);
    inariGroup.add(st);

    const mt = new THREE.Group();
    mt.position.set(tx, HIGH_Y + 0.04, tz);
    mt.rotation.y = -0.40;
    for (const cx of [-0.42, 0.42]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 8), blackBaseMat);
      base.position.set(cx, 0.11, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 1.25, 8), vermilionMat);
      col.position.set(cx, 0.65, 0);
      col.castShadow = true;
      mt.add(base, col);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.06), vermilionMat);
    bar1.position.y = 1.06;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.08, 0.10), vermilionMat);
    bar2.position.y = 1.28;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.03, 0.11), blackBaseMat);
    cap.position.y = 1.33;
    mt.add(bar1, bar2, cap);
    inariGroup.add(mt);

    // Red Inari Nobori Flags lining both sides of the path (小径两旁插着一面面红色的小旗)
    if (i < 4) {
      const side = i % 2 === 0 ? -0.68 : 0.68;
      const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.25, 6), bambooMat);
      flagPole.position.set(tx + side * 0.8, HIGH_Y + 0.62, tz - 0.15);
      const flagPivot = new THREE.Group();
      flagPivot.position.set(tx + side * 0.8, HIGH_Y + 1.15, tz - 0.15);
      const flagCloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.62),
        createCelMaterial({ color: 0xdd3b26, side: THREE.DoubleSide })
      );
      flagCloth.position.set(0.12, -0.31, 0);
      flagPivot.add(flagCloth);
      inariGroup.add(flagPole, flagPivot);
      swayItems.push({ obj: flagPivot, kind: 'flag', phase: i * 1.1, amp: 0.28 });
    }
  }

  // Miniature Inari Shrine at Rear-Right Corner (10.88, HIGH_Y, -10.55)
  const inariShrine = new THREE.Group();
  inariShrine.position.set(10.88, HIGH_Y, -10.55);
  inariShrine.rotation.y = -0.40;

  const iSteps = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.96), stoneMat);
  iSteps.position.y = 0.12;
  const iStep2 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.72), stoneMat);
  iStep2.position.y = 0.34;
  const iBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.66, 0.56), vermilionMat);
  iBody.position.y = 0.78;
  iBody.castShadow = true;
  addInkEdges(iBody, { opacity: 0.38 });
  const iRoof = buildCurvedShrineRoof(1.02, 0.92, 0.38, shrineRoofMat, darkWood);
  iRoof.position.y = 1.10;
  inariShrine.add(iSteps, iStep2, iBody, iRoof);

  // Pair of Stone Fox Statues Wearing Red Bibs (一对系着红围兜的狐像)
  const redBibMat = createCelMaterial({ color: 0xd93025 });
  [-0.44, 0.44].forEach((fx) => {
    const fox = new THREE.Group();
    fox.position.set(fx, 0.24, 0.36);
    const fBase = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.24), stoneMat);
    const fBody = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 7), stoneMat);
    fBody.position.y = 0.18;
    const fHead = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 6), stoneMat);
    fHead.rotation.x = Math.PI * 0.45;
    fHead.position.set(0, 0.32, 0.05);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 4), stoneMat);
    earL.position.set(-0.035, 0.38, 0.01);
    const earR = earL.clone();
    earR.position.x = 0.035;
    const bib = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.11, 6), redBibMat);
    bib.rotation.x = Math.PI;
    bib.position.set(0, 0.24, 0.04);
    fox.add(fBase, fBody, fHead, earL, earR, bib);
    inariShrine.add(fox);
  });

  // Steps Covered in Tiny White Porcelain Foxes & Tiny Sake Cups! (台阶上摆满白色的小狐狸瓷像，还有小酒杯和供品)
  for (let pf = 0; pf < 9; pf++) {
    const miniFox = new THREE.Group();
    const px = -0.32 + (pf % 5) * 0.16;
    const py = pf < 5 ? 0.24 : 0.45;
    const pz = pf < 5 ? 0.40 : 0.28;
    const mfB = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 6), whitePaperMat);
    mfB.position.y = 0.04;
    const mfBib = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.034), redBibMat);
    mfBib.position.y = 0.055;
    miniFox.add(mfB, mfBib);
    miniFox.position.set(px, py, pz);
    inariShrine.add(miniFox);
  }
  // Tiny sake cups
  for (const sx of [-0.09, 0.09]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.016, 0.028, 8), whitePaperMat);
    cup.position.set(sx, 0.465, 0.31);
    inariShrine.add(cup);
  }
  inariGroup.add(inariShrine);
  group.add(inariGroup);

  // =========================================================================
  // 9.5 WAYSIDE STONE SHRINE BESIDE SACRED GINKGO ROOTS (银杏树根旁石头小祠)
  // =========================================================================
  const rootHokora = new THREE.Group();
  rootHokora.position.set(-1.12, HIGH_Y, -4.78);
  rootHokora.rotation.y = 0.28;
  const rhPed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.44), stoneMat);
  rhPed.position.y = 0.10;
  const rhBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.32), stoneMat);
  rhBody.position.y = 0.38;
  const rhRoof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 4), stoneMat);
  rhRoof.rotation.y = Math.PI / 4;
  rhRoof.position.y = 0.68;
  const rhMoss = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 4), mossMat);
  rhMoss.rotation.y = Math.PI / 4;
  rhMoss.position.y = 0.75;
  addSilhouetteOutline(rhRoof, { thickness: 0.012 });
  rootHokora.add(rhPed, rhBody, rhRoof, rhMoss);
  group.add(rootHokora);

  return {
    group,
    inariFoxSpot: new THREE.Vector3(10.18, HIGH_Y + 0.05, -8.42),
    chozuDrinkSpot: new THREE.Vector3(4.78, HIGH_Y + 0.58, -5.22),
    toriiPerchSpot: new THREE.Vector3(8.35, 4.22, 9.80),
    lanternPerchSpot: new THREE.Vector3(6.12, 1.65, 2.60)
  };
}
