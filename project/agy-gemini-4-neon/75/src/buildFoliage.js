import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG, getCourtyardHeight, getStreamCenterX } from './config.js';
import { createToonMaterial, createToonMesh } from './toonMaterials.js';

/**
 * Builds all stylized anime foliage & botanical life (Sections 2.5, 2.7, 8.8, 9.5):
 * - Sacred Ginkgo Tree (御神木): thick trunk + shimenawa + layered golden canopy + distinct ginkgo fan-leaf cards + thick golden leaf carpet
 * - Multi-tone Japanese Maples (deep red, crimson, fiery orange) framing diorama corners & bends with distinct 7-lobed maple leaf cards
 * - Gnarled Black Pine leaning obliquely over the Fruit Tart Pond
 * - Leafless Persimmon Tree laden with bright orange persimmons behind right of Atelier
 * - Rear-edge Bamboo Grove (behind Atelier) & Cedar Forest (behind Shrine), height strictly below Ginkgo crown
 * - Red Spider Lilies (彼岸花) along stairs & stream, Pink Camellia & Red-berried Nandina by fence, Backlit Pampas Grass (芒草), Moss Mushrooms & Ground Leaf Carpets
 */
export function buildFoliage(scene, textures) {
  const rng = createRNG(99075);
  const root = new THREE.Group();
  root.name = 'foliage';

  const barkDarkMat = createToonMaterial({ color: 0x4f3a2e, rimStrength: 0.22 });
  const barkGinkgoMat = createToonMaterial({ color: 0x6b533e, rimStrength: 0.24 });
  const barkPineMat = createToonMaterial({ color: 0x5d4132, rimStrength: 0.22 });
  const ginkgoGoldMat = createToonMaterial({ color: PALETTE.ginkgoGold, translucency: 0.55, rimStrength: 0.36 });
  const ginkgoLightMat = createToonMaterial({ color: PALETTE.ginkgoLight, translucency: 0.62, rimStrength: 0.4 });
  const ginkgoDeepMat = createToonMaterial({ color: PALETTE.ginkgoDeep, translucency: 0.42, rimStrength: 0.3 });

  const mapleDeepMat = createToonMaterial({ color: PALETTE.mapleDeep, translucency: 0.48, rimStrength: 0.34 });
  const mapleMidMat = createToonMaterial({ color: PALETTE.mapleMid, translucency: 0.56, rimStrength: 0.38 });
  const mapleBrightMat = createToonMaterial({ color: PALETTE.mapleBright, translucency: 0.64, rimStrength: 0.42 });

  const pinePadMat = createToonMaterial({ color: PALETTE.pineGreen, translucency: 0.28, rimStrength: 0.26 });
  const cedarMat = createToonMaterial({ color: PALETTE.cedarDark, translucency: 0.2, rimStrength: 0.2 });
  const bambooCulmMat = createToonMaterial({ color: PALETTE.bambooGreen, specStrength: 0.32, rimStrength: 0.26 });
  const bambooLeafMat = createToonMaterial({ color: 0x6ba04c, translucency: 0.45, side: THREE.DoubleSide });

  const swayingCanopies = [];
  const swayingPampas = [];
  const leafCardDummy = new THREE.Object3D();

  // Instanced distinct leaf-card collectors (for recognizable Ginkgo fans & Maple stars up close!)
  const ginkgoCardMatrices = [];
  const mapleCardMatrices = [];
  const mapleCardColors = [];

  // =========================================================================
  // 1. SACRED GINKGO ANCIENT TREE (御神木) on Stone Terrace Corner (-0.6, 3.2, -5.6)
  // Peak height ~11.8 (~2x Atelier ridge), crown width ~7.2 (< 1/3 diorama)
  // =========================================================================
  const ginkgoGroup = new THREE.Group();
  ginkgoGroup.name = 'sacredGinkgo';
  ginkgoGroup.position.copy(DIORAMA.GINKGO_POS);

  // Sculpted flared ancient trunk
  const trunkPts = [
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(-0.08, 1.5, 0.08),
    new THREE.Vector3(0.06, 3.3, -0.04),
    new THREE.Vector3(0.14, 5.1, 0.05),
  ];
  const mainTrunk = createToonMesh(
    new THREE.CylinderGeometry(0.46, 0.88, 5.3, 12),
    barkGinkgoMat,
    { name: 'ginkgoTrunk', outline: 0.02 }
  );
  mainTrunk.position.y = 2.55;
  ginkgoGroup.add(mainTrunk);

  // Thick Sacred Shimenawa Rope + white Shide wrapped proudly around the Ginkgo trunk!
  const gRope = createToonMesh(
    new THREE.TorusGeometry(0.72, 0.115, 8, 20),
    createToonMaterial({ color: 0xdcc07a, rimStrength: 0.22 }),
    { outline: 0.012 }
  );
  gRope.rotation.x = Math.PI / 2 + 0.06;
  gRope.position.y = 1.68;
  ginkgoGroup.add(gRope);
  const shideMat = createToonMaterial({ color: 0xfdf9f0, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sh = createToonMesh(new THREE.PlaneGeometry(0.16, 0.34), shideMat, { castShadow: false });
    sh.position.set(Math.cos(a) * 0.78, 1.46, Math.sin(a) * 0.78);
    sh.rotation.y = -a + Math.PI / 2;
    ginkgoGroup.add(sh);
  }

  // Sweeping main boughs reaching out into the layered golden crown
  const boughTargets = [
    [-2.0, 5.6, 1.0, 0.24],
    [2.1, 5.9, 0.8, 0.24],
    [-1.4, 6.4, -1.6, 0.22],
    [1.6, 6.5, -1.5, 0.22],
    [0.0, 7.6, 0.2, 0.26],
  ];
  for (const [bx, by, bz, br] of boughTargets) {
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.8, 0),
      new THREE.Vector3(bx * 0.52, by * 0.82, bz * 0.52),
      new THREE.Vector3(bx, by, bz),
    ]);
    ginkgoGroup.add(createToonMesh(new THREE.TubeGeometry(bc, 10, br, 7, false), barkGinkgoMat, { outline: 0.014 }));
  }

  // Sculpted Anime Golden Cloud Canopy + dense painterly fan-shaped Ginkgo Leaf cards!
  const ginkgoCanopyPivot = new THREE.Group();
  ginkgoCanopyPivot.position.y = 4.55;
  const gPuffGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const gPuffs = [
    // Lower spreading golden boughs (flattened painterly tiers, no heavy internal ink seams!)
    [-2.2, 1.35, 1.1, 1.52, 0.62, ginkgoDeepMat],
    [2.15, 1.48, 0.9, 1.48, 0.64, ginkgoGoldMat],
    [-1.65, 1.8, -1.5, 1.5, 0.64, ginkgoDeepMat],
    [1.7, 1.85, -1.4, 1.48, 0.62, ginkgoGoldMat],
    [0.05, 1.5, 1.85, 1.48, 0.58, ginkgoGoldMat],
    [-0.1, 1.65, -1.9, 1.44, 0.62, ginkgoDeepMat],
    // Mid-crown luminous gold clouds
    [-1.35, 2.75, 0.55, 1.62, 0.72, ginkgoGoldMat],
    [1.35, 2.85, 0.35, 1.58, 0.72, ginkgoLightMat],
    [-0.75, 2.95, -0.95, 1.54, 0.7, ginkgoGoldMat],
    [0.95, 3.05, -0.85, 1.5, 0.68, ginkgoLightMat],
    // Sunlit crown peak (~Y = 3.2 + 4.55 + 3.9 = 11.65!)
    [0.0, 3.85, 0.05, 1.64, 0.76, ginkgoLightMat],
    [-0.65, 3.55, 0.65, 1.24, 0.68, ginkgoLightMat],
    [0.65, 3.65, -0.35, 1.22, 0.68, ginkgoGoldMat],
  ];
  for (const [px, py, pz, sr, sy, mat] of gPuffs) {
    const puff = createToonMesh(gPuffGeo, mat, { castShadow: true, receiveShadow: true });
    puff.position.set(px, py, pz);
    puff.scale.set(sr, sr * sy, sr * 0.95);
    puff.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    ginkgoCanopyPivot.add(puff);

    // Dense overlapping crisp recognizable Ginkgo fan leaf cards across the canopy silhouette!
    for (let k = 0; k < 18; k++) {
      const th = rng() * Math.PI * 2;
      const ph = (rng() - 0.32) * Math.PI * 0.85;
      const rr = sr * (0.86 + rng() * 0.28);
      leafCardDummy.position.set(
        DIORAMA.GINKGO_POS.x + px + Math.cos(th) * Math.cos(ph) * rr,
        DIORAMA.GINKGO_POS.y + 4.55 + py + Math.sin(ph) * rr * sy,
        DIORAMA.GINKGO_POS.z + pz + Math.sin(th) * Math.cos(ph) * rr
      );
      leafCardDummy.rotation.set((rng() - 0.5) * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 1.4);
      leafCardDummy.scale.setScalar(0.62 + rng() * 0.36);
      leafCardDummy.updateMatrix();
      ginkgoCardMatrices.push(leafCardDummy.matrix.clone());
    }
  }
  ginkgoGroup.add(ginkgoCanopyPivot);
  swayingCanopies.push({ group: ginkgoCanopyPivot, phase: 0.2, amp: 0.022 });
  root.add(ginkgoGroup);

  // =========================================================================
  // 2. MULTI-TONE JAPANESE MAPLES (枫树 — framing corners & bends, height ~4.4..5.1)
  // =========================================================================
  const buildMapleTree = (x, y, z, scale = 1.0, toneIdx = 0) => {
    const mg = new THREE.Group();
    mg.position.set(x, y, z);
    const trunkH = 2.55 * scale;
    // Graceful slightly S-curved maple trunk
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.14 * scale, trunkH * 0.45, -0.08 * scale),
      new THREE.Vector3(-0.08 * scale, trunkH, 0.1 * scale),
    ]);
    mg.add(createToonMesh(new THREE.TubeGeometry(tCurve, 10, 0.16 * scale, 7, false), barkDarkMat, { outline: 0.014 }));

    const mats = toneIdx === 0
      ? [mapleDeepMat, mapleMidMat, mapleBrightMat]
      : toneIdx === 1
        ? [mapleMidMat, mapleBrightMat, ginkgoGoldMat]
        : [mapleDeepMat, mapleDeepMat, mapleMidMat];
    const cardHexes = toneIdx === 0
      ? [PALETTE.mapleDeep, PALETTE.mapleMid, PALETTE.mapleBright]
      : [PALETTE.mapleMid, PALETTE.mapleBright, PALETTE.ginkgoGold];

    const canopy = new THREE.Group();
    canopy.position.set(-0.08 * scale, trunkH, 0.1 * scale);

    const layers = [
      [-1.15, 0.35, 0.55, 1.06, 0.42, 0],
      [1.1, 0.5, -0.35, 1.02, 0.42, 1],
      [0.15, 0.65, -0.95, 0.96, 0.42, 0],
      [-0.45, 0.95, 0.85, 0.94, 0.4, 2],
      [0.65, 1.15, 0.45, 0.98, 0.42, 1],
      [0.0, 1.52, 0.0, 1.12, 0.46, 2],
    ];
    for (const [lx, ly, lz, lr, lsy, mi] of layers) {
      const puff = createToonMesh(gPuffGeo, mats[mi], { castShadow: true, receiveShadow: true });
      puff.position.set(lx * scale, ly * scale, lz * scale);
      puff.scale.set(lr * scale, lr * lsy * scale, lr * 0.92 * scale);
      puff.rotation.y = rng() * Math.PI;
      canopy.add(puff);

      // Attach dense painterly 7-lobed maple leaf cards across every Japanese maple tier!
      for (let k = 0; k < 12; k++) {
        const th = rng() * Math.PI * 2;
        const ph = (rng() - 0.32) * Math.PI * 0.72;
        const rr = lr * scale * (0.85 + rng() * 0.3);
        leafCardDummy.position.set(
          x - 0.08 * scale + lx * scale + Math.cos(th) * Math.cos(ph) * rr,
          y + trunkH + ly * scale + Math.sin(ph) * rr * lsy,
          z + 0.1 * scale + lz * scale + Math.sin(th) * Math.cos(ph) * rr
        );
        leafCardDummy.rotation.set((rng() - 0.5) * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 1.4);
        leafCardDummy.scale.setScalar((0.56 + rng() * 0.34) * scale);
        leafCardDummy.updateMatrix();
        mapleCardMatrices.push(leafCardDummy.matrix.clone());
        mapleCardColors.push(cardHexes[mi]);
      }
    }
    mg.add(canopy);
    swayingCanopies.push({ group: canopy, phase: rng() * 6.28, amp: 0.032 });
    root.add(mg);
  };

  // Placed thoughtfully around diorama corners & scenic bends — framing without obstructing Gate, Torii, Pond, Atelier or Moon Window!
  buildMapleTree(-11.0, 0.02, 9.2, 0.95, 0);
  buildMapleTree(-10.9, 0.02, 1.9, 0.88, 1);
  buildMapleTree(-10.8, 0.02, -9.4, 0.9, 2);
  buildMapleTree(10.95, 0.02, 10.65, 0.94, 0);
  buildMapleTree(11.15, 0.04, 1.55, 0.96, 1);
  buildMapleTree(11.0, DIORAMA.TERRACE_Y, -5.2, 0.85, 0);

  // Build the two InstancedMesh crisp leaf-card overlays (Maple 7-lobe + Ginkgo fan!)
  const leafCardGeo = new THREE.PlaneGeometry(1, 1);
  const ginkgoCardMat = createToonMaterial({
    map: textures.ginkgoLeaf,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    translucency: 0.65,
    rimStrength: 0.25,
  });
  const ginkgoLeafInst = new THREE.InstancedMesh(leafCardGeo, ginkgoCardMat, ginkgoCardMatrices.length);
  ginkgoCardMatrices.forEach((m, i) => ginkgoLeafInst.setMatrixAt(i, m));
  ginkgoLeafInst.instanceMatrix.needsUpdate = true;
  root.add(ginkgoLeafInst);

  const mapleCardMat = createToonMaterial({
    map: textures.mapleLeaf,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    translucency: 0.62,
    rimStrength: 0.25,
  });
  const mapleLeafInst = new THREE.InstancedMesh(leafCardGeo, mapleCardMat, mapleCardMatrices.length);
  const cTmp = new THREE.Color();
  mapleCardMatrices.forEach((m, i) => {
    mapleLeafInst.setMatrixAt(i, m);
    cTmp.setHex(mapleCardColors[i]);
    mapleLeafInst.setColorAt(i, cTmp);
  });
  mapleLeafInst.instanceMatrix.needsUpdate = true;
  if (mapleLeafInst.instanceColor) mapleLeafInst.instanceColor.needsUpdate = true;
  root.add(mapleLeafInst);

  // =========================================================================
  // 3. GNARLED JAPANESE PINE LEANING OVER THE FRUIT TART POND (姿态遒劲的松)
  // =========================================================================
  const pineGroup = new THREE.Group();
  pineGroup.name = 'pondOverhangingPine';
  const pineRootPos = new THREE.Vector3(3.15, 0.04, 5.75);
  pineGroup.position.copy(pineRootPos);
  const pineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.35, 1.35, 0.45),
    new THREE.Vector3(-1.35, 2.25, 1.15),
    new THREE.Vector3(-2.55, 2.38, 1.65),
  ]);
  pineGroup.add(createToonMesh(new THREE.TubeGeometry(pineCurve, 16, 0.17, 8, false), barkPineMat, { outline: 0.015 }));
  // Secondary upper branch
  const pineBranch2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.75, 1.75, 0.72),
    new THREE.Vector3(-0.35, 2.82, 0.52),
    new THREE.Vector3(0.35, 3.25, 0.15),
  ]);
  pineGroup.add(createToonMesh(new THREE.TubeGeometry(pineBranch2, 10, 0.1, 7, false), barkPineMat, { outline: 0.012 }));
  // Sculpted tiered anime pine foliage cloud pads overhanging the turquoise pond!
  const pinePads = [
    [-2.65, 2.48, 1.72, 1.02, 0.42],
    [-1.78, 2.62, 1.32, 1.12, 0.45],
    [-0.85, 2.35, 0.85, 0.92, 0.42],
    [-0.25, 3.15, 0.45, 1.05, 0.46],
    [0.45, 3.35, 0.12, 0.95, 0.42],
  ];
  for (const [px, py, pz, pr, psy] of pinePads) {
    const pad = createToonMesh(gPuffGeo, pinePadMat, { outline: 0.015 });
    pad.position.set(px, py, pz);
    pad.scale.set(pr, pr * psy, pr * 0.88);
    pineGroup.add(pad);
  }
  root.add(pineGroup);

  // =========================================================================
  // 4. LEAFLESS AUTUMN PERSIMMON TREE (挂满橙色柿子的柿子树) right-rear of Atelier
  // =========================================================================
  const persTree = new THREE.Group();
  persTree.name = 'persimmonTree';
  persTree.position.set(-3.38, 0.04, -7.85);
  const ptCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 1.5, 0.08),
    new THREE.Vector3(-0.08, 3.2, -0.05),
    new THREE.Vector3(0.18, 4.45, 0.15),
  ]);
  persTree.add(createToonMesh(new THREE.TubeGeometry(ptCurve, 12, 0.14, 7, false), barkDarkMat, { outline: 0.014 }));
  const pFruitMat = createToonMaterial({ color: 0xf4791f, specStrength: 0.42, rimStrength: 0.34 });
  const pBranchTips = [
    [-1.15, 3.85, 0.75], [1.1, 4.15, 0.65], [-0.95, 4.55, -0.82],
    [0.95, 4.75, -0.68], [0.15, 5.15, 0.45], [-0.45, 4.95, 0.95], [0.75, 3.75, 1.05],
  ];
  for (const [tx, ty, tz] of pBranchTips) {
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.85, 0),
      new THREE.Vector3(tx * 0.55, ty * 0.88, tz * 0.55),
      new THREE.Vector3(tx, ty, tz),
    ]);
    persTree.add(createToonMesh(new THREE.TubeGeometry(bc, 8, 0.055, 6, false), barkDarkMat, { outline: 0.008 }));
    // Bright glossy orange persimmons dangling from bare twigs!
    for (let f = 0; f < 4; f++) {
      const u = 0.55 + (f / 4) * 0.45;
      const bp = bc.getPoint(u);
      const fr = createToonMesh(new THREE.SphereGeometry(0.105, 8, 7), pFruitMat, { outline: 0.008 });
      fr.scale.set(1.06, 0.86, 1.06);
      fr.position.set(bp.x + (rng() - 0.5) * 0.32, bp.y - 0.08 + (rng() - 0.5) * 0.14, bp.z + (rng() - 0.5) * 0.32);
      persTree.add(fr);
    }
  }
  root.add(persTree);

  // =========================================================================
  // 5. REAR-EDGE BAMBOO GROVE (behind Atelier) & CEDAR FOREST (behind Shrine)
  // Both strictly lower than Sacred Ginkgo peak (11.8)!
  // =========================================================================
  // 5a. Bamboo Grove (X in [-11.5, -2.7], Z in [-11.5, -9.8])
  const bambooCount = 28;
  const culmGeo = new THREE.CylinderGeometry(0.068, 0.085, 6.2, 7);
  const culmInst = new THREE.InstancedMesh(culmGeo, bambooCulmMat, bambooCount);
  culmInst.castShadow = true;
  culmInst.receiveShadow = true;
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < bambooCount; i++) {
    const bx = -11.4 + (i / (bambooCount - 1)) * 8.6 + (rng() - 0.5) * 0.35;
    const bz = -11.45 + rng() * 1.45;
    const bh = 0.78 + rng() * 0.44; // Top Y ~ 5.0..7.6 (well below Ginkgo 11.8!)
    bDummy.position.set(bx, 3.1 * bh, bz);
    bDummy.rotation.set((rng() - 0.5) * 0.09, rng() * Math.PI, (rng() - 0.5) * 0.09);
    bDummy.scale.set(1, bh, 1);
    bDummy.updateMatrix();
    culmInst.setMatrixAt(i, bDummy.matrix);

    // Delicate airy feathered bamboo leaf sprays near upper culms
    for (let s = 0; s < 3; s++) {
      const ang = rng() * Math.PI * 2;
      const spray = createToonMesh(new THREE.ConeGeometry(0.18, 0.78, 4), bambooLeafMat, { castShadow: false });
      spray.scale.set(1.2, 0.35, 0.9);
      spray.position.set(bx + Math.cos(ang) * 0.3, (4.3 + s * 0.65) * bh, bz + Math.sin(ang) * 0.3);
      spray.rotation.set(0.45 + rng() * 0.4, ang, (rng() - 0.5) * 0.6);
      root.add(spray);
    }
  }
  culmInst.instanceMatrix.needsUpdate = true;
  root.add(culmInst);

  // 5b. Cedar Forest (杉林) strictly along back edge behind the Shrine — staggered organic heights & widths
  const cedarSpecs = [
    [2.4, -11.1, 0.88, 1.0], [3.65, -11.45, 1.12, 0.92], [4.95, -10.95, 0.82, 1.08],
    [6.15, -11.45, 1.04, 0.95], [7.45, -11.55, 1.14, 1.04], [8.65, -11.2, 0.9, 0.96],
    [9.85, -11.48, 1.02, 0.92], [11.2, -11.15, 0.86, 1.04],
  ];
  const cedarMidMat = createToonMaterial({ color: 0x355b48, translucency: 0.22, rimStrength: 0.24 });
  for (let ci = 0; ci < cedarSpecs.length; ci++) {
    const [cx, cz, sc, wMul] = cedarSpecs[ci];
    const cg = new THREE.Group();
    cg.position.set(cx, DIORAMA.TERRACE_Y, cz);
    cg.add(createToonMesh(new THREE.CylinderGeometry(0.14 * sc, 0.24 * sc, 2.2 * sc, 7), barkDarkMat, { outline: 0.012 }).translateY(1.1 * sc));
    for (let t = 0; t < 5; t++) {
      const cone = createToonMesh(
        new THREE.ConeGeometry((1.35 - t * 0.21) * sc * wMul, 1.55 * sc, 9),
        t >= 3 ? cedarMidMat : cedarMat,
        { castShadow: true, receiveShadow: true }
      );
      cone.position.y = (1.85 + t * 0.92) * sc; // Max peak ~ 3.2 + 6.4 = 9.6 < 11.7 Ginkgo!
      cone.rotation.y = ci * 0.7 + t * 0.5;
      cg.add(cone);
    }
    root.add(cg);
  }

  // =========================================================================
  // 6. SPIDER LILIES (彼岸花), CAMELLIA, NANDINA, PAMPAS GRASS (芒草), MUSHROOMS & FALLEN CARPETS
  // =========================================================================
  // 6a. Red Spider Lilies (彼岸花) clustering along the Stone Stairs & Stream banks!
  const lilyMat = createToonMaterial({ color: PALETTE.spiderLilyRed, translucency: 0.45, rimStrength: 0.35 });
  const lilyStemMat = createToonMaterial({ color: 0x3b6834 });
  const addSpiderLilyCluster = (cx, cy, cz, count = 6) => {
    const lg = new THREE.Group();
    lg.position.set(cx, cy, cz);
    for (let i = 0; i < count; i++) {
      const ox = (rng() - 0.5) * 0.55;
      const oz = (rng() - 0.5) * 0.55;
      const h = 0.36 + rng() * 0.22;
      lg.add(createToonMesh(new THREE.CylinderGeometry(0.01, 0.012, h, 4), lilyStemMat, { castShadow: false }).translateX(ox).translateY(h / 2).translateZ(oz));
      // Starry radial crimson head
      const head = createToonMesh(new THREE.OctahedronGeometry(0.088, 0), lilyMat, { castShadow: false });
      head.scale.set(1.3, 0.72, 1.3);
      head.position.set(ox, h + 0.04, oz);
      head.rotation.y = rng() * Math.PI;
      lg.add(head);
    }
    root.add(lg);
  };
  // Flanking both sides of the Stone Stairway Sando
  for (let i = 0; i < 6; i++) {
    const z = 3.6 - i * 1.32;
    const y = ((DIORAMA.STAIRS_BOTTOM_Z - z) / (DIORAMA.STAIRS_BOTTOM_Z - DIORAMA.STAIRS_TOP_Z)) * DIORAMA.TERRACE_Y;
    addSpiderLilyCluster(DIORAMA.SANDO_X - 1.85, Math.max(0.04, y), z, 5);
    addSpiderLilyCluster(DIORAMA.SANDO_X + 1.85, Math.max(0.04, y), z, 5);
  }
  // Along mossy stream banks
  for (const sz of [-2.8, -0.5, 2.2]) {
    const sx = getStreamCenterX(sz);
    addSpiderLilyCluster(sx - 0.92, 0.04, sz, 5);
    addSpiderLilyCluster(sx + 0.95, 0.04, sz + 0.3, 4);
  }

  // 6b. Pink Camellia (山茶) & Red-Berried Nandina (南天竹) beside the front-left Bamboo Fence!
  const camBush = new THREE.Group();
  camBush.position.set(-10.85, 0.04, 10.15);
  camBush.add(createToonMesh(new THREE.DodecahedronGeometry(0.68, 1), createToonMaterial({ color: 0x355f38 }), { outline: 0.012 }).translateY(0.55));
  const pinkMat = createToonMaterial({ color: 0xf27292, translucency: 0.4 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    camBush.add(createToonMesh(new THREE.SphereGeometry(0.095, 8, 6), pinkMat, { castShadow: false }).translateX(Math.cos(a) * 0.56).translateY(0.55 + (rng() - 0.5) * 0.42).translateZ(Math.sin(a) * 0.56));
  }
  root.add(camBush);

  const nandina = new THREE.Group();
  nandina.position.set(-6.45, 0.04, 10.2);
  const berryMat = createToonMaterial({ color: 0xdd2824, specStrength: 0.5 });
  for (let s = 0; s < 5; s++) {
    const sx = (rng() - 0.5) * 0.42, sz = (rng() - 0.5) * 0.42;
    const h = 0.82 + rng() * 0.48;
    nandina.add(createToonMesh(new THREE.CylinderGeometry(0.014, 0.018, h, 5), bambooCulmMat, { castShadow: false }).translateX(sx).translateY(h / 2).translateZ(sz));
    nandina.add(createToonMesh(new THREE.DodecahedronGeometry(0.18, 0), createToonMaterial({ color: 0x4c7c3e }), { castShadow: false }).translateX(sx).translateY(h * 0.85).translateZ(sz));
    // Hanging crimson berry clusters!
    for (let b = 0; b < 4; b++) {
      nandina.add(createToonMesh(new THREE.SphereGeometry(0.038, 6, 5), berryMat, { castShadow: false }).translateX(sx + (rng() - 0.5) * 0.14).translateY(h + 0.04 - b * 0.05).translateZ(sz + (rng() - 0.5) * 0.14));
    }
  }
  root.add(nandina);

  // 6c. Silvery Backlit Pampas Grass (芒草 — bows in waves when wind gusts blow!)
  const pampasBladeMat = createToonMaterial({ color: 0x7e8a4a, side: THREE.DoubleSide });
  const pampasPlumeMat = createToonMaterial({
    color: PALETTE.pampasCream,
    emissive: 0xfff3d8,
    emissiveIntensity: 0.22,
    translucency: 0.65,
    rimStrength: 0.55,
  });
  const pampasClusters = [
    [3.35, 7.65], [3.65, 8.85], [3.25, 10.15], // East pond shore
    [-3.65, 10.15], [-3.45, 6.25],              // West pond shore
    [2.55, -2.95], [0.15, -3.25],               // Below stone terrace slope
  ];
  for (let ci = 0; ci < pampasClusters.length; ci++) {
    const [px, pz] = pampasClusters[ci];
    const py = Math.max(0.02, getCourtyardHeight(px, pz));
    for (let k = 0; k < 6; k++) {
      const stalkPivot = new THREE.Group();
      stalkPivot.position.set(px + (rng() - 0.5) * 0.68, py, pz + (rng() - 0.5) * 0.68);
      const h = 0.85 + rng() * 0.55;
      const stem = createToonMesh(new THREE.CylinderGeometry(0.008, 0.014, h, 4), pampasBladeMat, { castShadow: false });
      stem.position.y = h / 2;
      stalkPivot.add(stem);
      const plume = createToonMesh(new THREE.ConeGeometry(0.068, 0.36, 6), pampasPlumeMat, { castShadow: false });
      plume.position.set(0.04, h + 0.14, 0);
      plume.rotation.z = -0.22;
      stalkPivot.add(plume);
      root.add(stalkPivot);
      swayingPampas.push({
        pivot: stalkPivot,
        phase: ci * 1.1 + k * 0.55,
        baseRotZ: (rng() - 0.5) * 0.22,
        baseRotX: (rng() - 0.5) * 0.22,
        xPos: px,
      });
    }
  }

  // 6d. Cute Tiny Moss Mushrooms (小蘑菇) sprouting on courtyard moss mounds
  const mushStemMat = createToonMaterial({ color: 0xf4ecd8 });
  const mushCapMat = createToonMaterial({ color: 0xc86a3a, rimStrength: 0.28 });
  const mushSpots = [[-2.4, 1.4], [-2.28, 1.52], [-1.35, 3.85], [2.45, 3.45], [-6.85, 6.15], [-3.25, -0.85]];
  for (const [mx, mz] of mushSpots) {
    const my = Math.max(0.04, getCourtyardHeight(mx, mz));
    const mg = new THREE.Group();
    mg.position.set(mx, my, mz);
    mg.add(createToonMesh(new THREE.CylinderGeometry(0.025, 0.032, 0.11, 6), mushStemMat, { castShadow: false }).translateY(0.055));
    mg.add(createToonMesh(new THREE.SphereGeometry(0.075, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), mushCapMat, { outline: 0.006 }).translateY(0.1));
    root.add(mg);
  }

  // 6e. Thick Fallen Autumn Leaf Carpets (distinct golden Ginkgo fan leaves under Sacred Ginkgo + crimson 7-lobed Maple leaves on stairs, moss & pond!)
  const groundLeafGeo = new THREE.PlaneGeometry(0.24, 0.24);
  groundLeafGeo.rotateX(-Math.PI / 2);
  const ginkgoGroundMat = createToonMaterial({
    map: textures.ginkgoLeaf,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });
  const mapleGroundMat = createToonMaterial({
    map: textures.mapleLeaf,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });

  const ginkgoCarpetCount = 135;
  const mapleCarpetCount = 125;
  const ginkgoCarpet = new THREE.InstancedMesh(groundLeafGeo, ginkgoGroundMat, ginkgoCarpetCount);
  const mapleCarpet = new THREE.InstancedMesh(groundLeafGeo, mapleGroundMat, mapleCarpetCount);
  const gld = new THREE.Object3D();

  for (let i = 0; i < ginkgoCarpetCount; i++) {
    const onTerrace = i < 72;
    const a = rng() * Math.PI * 2;
    const rad = 0.55 + rng() * 3.15;
    let lx = DIORAMA.GINKGO_POS.x + Math.cos(a) * rad;
    let lz = DIORAMA.GINKGO_POS.z + Math.sin(a) * rad;
    let ly;
    if (onTerrace) {
      lx = THREE.MathUtils.clamp(lx, DIORAMA.TERRACE_MIN_X + 0.2, 3.6);
      lz = THREE.MathUtils.clamp(lz, -9.2, DIORAMA.TERRACE_MAX_Z - 0.15);
      ly = DIORAMA.TERRACE_Y + 0.095;
    } else {
      lx = -2.4 + rng() * 3.8;
      lz = -3.6 + rng() * 4.2;
      ly = Math.max(0.04, getCourtyardHeight(lx, lz)) + 0.035;
    }
    gld.position.set(lx, ly, lz);
    gld.rotation.set(0, rng() * Math.PI * 2, 0);
    gld.scale.setScalar(0.85 + rng() * 0.65);
    gld.updateMatrix();
    ginkgoCarpet.setMatrixAt(i, gld.matrix);
  }
  ginkgoCarpet.instanceMatrix.needsUpdate = true;
  root.add(ginkgoCarpet);

  for (let i = 0; i < mapleCarpetCount; i++) {
    let lx, ly, lz, sc = 0.72 + rng() * 0.5;
    if (i < 42) {
      // Delicate fallen maple leaves tucked near edges of the Stone Stairway Sando treads
      const step = Math.floor(rng() * 16);
      const frac = (step + 0.5) / 16;
      const sideBias = (rng() > 0.5 ? 1 : -1) * (0.48 + rng() * 0.8);
      lx = DIORAMA.SANDO_X + sideBias;
      lz = DIORAMA.STAIRS_BOTTOM_Z - frac * (DIORAMA.STAIRS_BOTTOM_Z - DIORAMA.STAIRS_TOP_Z);
      ly = ((step + 1) / 16) * DIORAMA.TERRACE_Y + 0.025;
      sc = 0.62 + rng() * 0.32;
    } else {
      lx = (rng() - 0.5) * 21.0;
      lz = -3.4 + rng() * 14.5;
      if (Math.hypot(lx - DIORAMA.POND_CENTER_X, lz - DIORAMA.POND_CENTER_Z) < DIORAMA.POND_RADIUS + 0.25) {
        ly = DIORAMA.POND_WATER_Y + 0.018;
      } else {
        ly = Math.max(0.04, getCourtyardHeight(lx, lz)) + 0.032;
      }
    }
    gld.position.set(lx, ly, lz);
    gld.rotation.set(0, rng() * Math.PI * 2, 0);
    gld.scale.setScalar(sc);
    gld.updateMatrix();
    mapleCarpet.setMatrixAt(i, gld.matrix);
  }
  mapleCarpet.instanceMatrix.needsUpdate = true;
  root.add(mapleCarpet);

  scene.add(root);

  return {
    root,
    swayingCanopies,
    swayingPampas,
  };
}
