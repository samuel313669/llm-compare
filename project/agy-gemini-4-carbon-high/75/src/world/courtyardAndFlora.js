import * as THREE from '../vendor/three.module.min.js';
import { createCelMaterial, addInkEdges, addSilhouetteOutline } from '../materials/toonShader.js';
import {
  seededRng,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry,
  createStoneLantern,
  createShimenawa,
  createFlowerBouquet,
  createMossyRock
} from '../utils/geomHelpers.js';
import { getStreamPoint } from './baseAndTerrain.js';

export function buildCourtyardAndFlora(textures, sharedMats, swayItems) {
  const rng = seededRng(7508);
  const group = new THREE.Group();
  group.name = 'CourtyardAndFlora';

  const darkWood = sharedMats.darkWood;
  const stoneMat = sharedMats.stone;
  const mossMat = sharedMats.moss;
  const bambooGreenMat = createCelMaterial({ color: 0x628c44, rimStrength: 0.25, windSway: 0.35 });
  const bambooDryMat = createCelMaterial({ color: 0xc5a562, rimStrength: 0.2 });
  const vermilionMat = createCelMaterial({
    map: textures.vermilionLacquer,
    color: 0xe2492e,
    rimStrength: 0.32
  });
  const redFeltMat = createCelMaterial({ color: 0xd42f26, rimStrength: 0.28 });

  // =========================================================================
  // 8.2 GARDEN GATE, BAMBOO FENCE, RED POSTBOX, BICYCLE & STONE WELL
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-8.35, 0.02, 11.45);
  for (const gx of [-0.68, 0.68]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.08, 0.14), darkWood);
    post.position.set(gx, 1.04, 0);
    post.castShadow = true;
    addInkEdges(post, { opacity: 0.35 });
    gateGroup.add(post);
  }
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.16), darkWood);
  gateBeam.position.y = 1.88;
  const gateRoofL = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.08, 0.56),
    createCelMaterial({ color: 0x3d414c, specularStrength: 0.4 })
  );
  gateRoofL.position.set(0, 2.16, -0.22);
  gateRoofL.rotation.x = -0.34;
  gateRoofL.castShadow = true;
  const gateRoofF = gateRoofL.clone();
  gateRoofF.position.z = 0.22;
  gateRoofF.rotation.x = 0.34;
  // Half-open slatted wooden gate doors inviting entry
  [-0.58, 0.58].forEach((dx, idx) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.45, 0.05), darkWood);
    door.position.set(dx * 0.72, 0.80, -0.22);
    door.rotation.y = idx === 0 ? 1.15 : -1.10;
    addInkEdges(door, { opacity: 0.35 });
    gateGroup.add(door);
  });
  gateGroup.add(gateBeam, gateRoofL, gateRoofF);
  group.add(gateGroup);

  // Woven Bamboo Fences Flanking the Garden Gate
  const buildBambooFence = (x0, x1, z) => {
    const w = x1 - x0;
    const fg = new THREE.Group();
    fg.position.set((x0 + x1) * 0.5, 0.02, z);
    for (const ry of [0.35, 0.92]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, w, 6), bambooDryMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.y = ry;
      fg.add(rail);
    }
    const slats = Math.floor(w / 0.16);
    for (let i = 0; i <= slats; i++) {
      const sx = -w * 0.5 + (i / slats) * w;
      const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.12, 5), bambooDryMat);
      s1.position.set(sx, 0.56, 0);
      s1.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
      fg.add(s1);
    }
    return fg;
  };
  group.add(buildBambooFence(-11.75, -9.15, 11.45));
  group.add(buildBambooFence(-7.55, -4.15, 11.45));

  // Nostalgic Round Red Postbox beside Gatepost (红色的老邮筒)
  const postbox = new THREE.Group();
  postbox.position.set(-9.55, 0.02, 11.52);
  const pbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.22, 12), sharedMats.stone);
  pbBase.position.y = 0.11;
  const pbBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.86, 14), redFeltMat);
  pbBody.position.y = 0.64;
  pbBody.castShadow = true;
  addSilhouetteOutline(pbBody, { thickness: 0.011 });
  const pbDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), redFeltMat);
  pbDome.position.y = 1.07;
  const pbSlot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), sharedMats.darkWood);
  pbSlot.position.set(0, 0.88, 0.15);
  postbox.add(pbBase, pbBody, pbDome, pbSlot);
  group.add(postbox);

  // Vintage Bicycle Leaning Against Bamboo Fence with Wrapped Bouquet in Front Basket (旧自行车，车筐里放着一束包好的花)
  const bike = new THREE.Group();
  bike.position.set(-6.35, 0.02, 11.18);
  bike.rotation.y = 0.12;
  bike.rotation.x = -0.14; // leaning back against bamboo fence!
  const bikeFrameMat = createCelMaterial({ color: 0x365b5c, specularStrength: 0.5 });
  const tireMat = createCelMaterial({ color: 0x28272c });
  const leatherMat = createCelMaterial({ color: 0x7b4728 });

  [-0.52, 0.52].forEach((wx) => {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 8, 22), tireMat);
    tire.position.set(wx, 0.34, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), sharedMats.stone);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, 0.34, 0);
    bike.add(tire, hub);
  });
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.92, 6), bikeFrameMat);
  topTube.rotation.z = Math.PI / 2 - 0.08;
  topTube.position.set(0, 0.66, 0);
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 6), bikeFrameMat);
  downTube.rotation.z = 0.72;
  downTube.position.set(0.22, 0.52, 0);
  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 6), bikeFrameMat);
  seatPost.rotation.z = 0.18;
  seatPost.position.set(-0.22, 0.56, 0);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.58, 6), bikeFrameMat);
  fork.rotation.z = 0.22;
  fork.position.set(0.46, 0.58, 0);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), sharedMats.stone);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(0.39, 0.88, 0);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 0.13), leatherMat);
  saddle.position.set(-0.28, 0.80, 0);
  const bikeBasket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.28), bambooDryMat);
  bikeBasket.position.set(0.56, 0.74, 0);
  addInkEdges(bikeBasket, { opacity: 0.35 });
  const basketPaper = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), createCelMaterial({ color: 0xd7b17e }));
  basketPaper.rotation.x = Math.PI;
  basketPaper.rotation.z = -0.35;
  basketPaper.position.set(0.58, 0.82, 0);
  const basketFlowers = createFlowerBouquet('cosmos', 5, 811);
  basketFlowers.scale.setScalar(0.75);
  basketFlowers.position.set(0.60, 0.76, 0);
  bike.add(topTube, downTube, seatPost, fork, handleBar, saddle, bikeBasket, basketPaper, basketFlowers);
  group.add(bike);

  // Stone Well with Wooden Lid, Pulley Frame & Wooden Bucket (8.2 带木盖和辘轳的石井，井边放着木桶)
  const well = new THREE.Group();
  well.position.set(-10.25, 0.02, 8.55);
  const wellRing = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.62, 10), stoneMat);
  wellRing.position.y = 0.31;
  wellRing.castShadow = true;
  addSilhouetteOutline(wellRing, { thickness: 0.013 });
  const wellDark = new THREE.Mesh(new THREE.CircleGeometry(0.42, 10), createCelMaterial({ color: 0x1e2c3a }));
  wellDark.rotation.x = -Math.PI / 2;
  wellDark.position.y = 0.625;
  const wellLid = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.05, 0.54), darkWood);
  wellLid.position.set(0, 0.65, -0.24);
  addInkEdges(wellLid, { opacity: 0.35 });
  for (const px of [-0.46, 0.46]) {
    const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.56, 0.07), darkWood);
    pPost.position.set(px, 0.78, 0);
    pPost.castShadow = true;
    well.add(pPost);
  }
  const pCross = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.09), darkWood);
  pCross.position.y = 1.52;
  const pRoof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.30, 4), darkWood);
  pRoof.rotation.y = Math.PI / 4;
  pRoof.position.y = 1.72;
  const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), darkWood);
  pulleyWheel.rotation.z = Math.PI / 2;
  pulleyWheel.position.y = 1.38;
  const wellRope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.85, 5), bambooDryMat);
  wellRope.position.set(0, 0.96, 0.08);
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.11, 0.24, 10),
    createCelMaterial({ color: 0xa67c4e })
  );
  bucket.position.set(0.68, 0.12, 0.24);
  addSilhouetteOutline(bucket, { thickness: 0.009 });
  well.add(wellRing, wellDark, wellLid, pCross, pRoof, pulleyWheel, wellRope, bucket);
  group.add(well);

  // =========================================================================
  // 8.3 TIERED BONSAI STAND, CHRYSANTHEMUM DISPLAY & CERAMIC GOLDFISH VAT
  // =========================================================================
  const bonsaiArea = new THREE.Group();
  bonsaiArea.position.set(-10.15, 0.02, 1.45);
  bonsaiArea.rotation.y = 0.28;

  // 3-tier stepped wooden shelf
  for (let tier = 0; tier < 3; tier++) {
    const ty = 0.24 + tier * 0.26;
    const tz = (1 - tier) * 0.30;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.045, 0.28), darkWood);
    plank.position.set(0, ty, tz);
    plank.castShadow = true;
    addInkEdges(plank, { opacity: 0.35 });
    for (const lx of [-0.68, 0.68]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, ty, 0.05), darkWood);
      leg.position.set(lx, ty * 0.5, tz);
      bonsaiArea.add(leg);
    }
    bonsaiArea.add(plank);

    // Populate each tier with miniature Pine/Maple Bonsai & Kokedama Moss Balls!
    for (let k = -1; k <= 1; k++) {
      const bx = k * 0.46;
      if ((tier + k) % 2 === 0) {
        // Bonsai pot + miniature gnarled trunk + red maple or green pine crown
        const bPot = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.06, 0.18),
          createCelMaterial({ color: 0x3b4d5e, specularStrength: 0.45 })
        );
        bPot.position.set(bx, ty + 0.05, tz);
        const bTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.18, 6), darkWood);
        bTrunk.position.set(bx, ty + 0.14, tz);
        bTrunk.rotation.z = 0.25 * (k || 1);
        const isMapleBonsai = tier === 2 || k === 1;
        const bCrown = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.13, 1),
          createCelMaterial({ color: isMapleBonsai ? 0xd94328 : 0x3a6e3e, translucency: 0.4 })
        );
        bCrown.scale.y = 0.65;
        bCrown.position.set(bx - 0.04 * (k || 1), ty + 0.24, tz);
        addSilhouetteOutline(bCrown, { thickness: 0.008 });
        bonsaiArea.add(bPot, bTrunk, bCrown);
      } else {
        // Kokedama round moss ball (苔球)
        const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.02, 10), stoneMat);
        saucer.position.set(bx, ty + 0.03, tz);
        const mossBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mossMat);
        mossBall.position.set(bx, ty + 0.095, tz);
        const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 5), bambooGreenMat);
        sprout.position.set(bx, ty + 0.19, tz);
        bonsaiArea.add(saucer, mossBall, sprout);
      }
    }
  }

  // Rows of Large-Flowered Potted Chrysanthemums in Yellow, White & Purple (黄、白、紫按颜色排开，花朵硕大)
  const mumColors = [0xf4be2c, 0xf7f3ea, 0x8956c2];
  for (let row = 0; row < 3; row++) {
    const mColMat = createCelMaterial({ color: mumColors[row], translucency: 0.45 });
    for (let col = 0; col < 3; col++) {
      const mx = 0.98 + col * 0.30;
      const mz = -0.32 + row * 0.34;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 10), createCelMaterial({ color: 0xb26240 }));
      pot.position.set(mx, 0.08, mz);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bambooGreenMat);
      leaves.position.set(mx, 0.19, mz);
      // Plump oversized chrysanthemum bloom
      const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 1), mColMat);
      bloom.scale.y = 0.78;
      bloom.position.set(mx, 0.29, mz);
      addSilhouetteOutline(bloom, { thickness: 0.008 });
      bonsaiArea.add(pot, leaves, bloom);
    }
  }

  // Spare Pots, Small Garden Trowel & Large Glazed Ceramic Goldfish Vat (架脚边放着花盆、小铲和一只大陶缸)
  const trowelBlade = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 4), stoneMat);
  trowelBlade.rotation.x = Math.PI / 2;
  trowelBlade.position.set(-0.55, 0.025, 0.62);
  const trowelGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.10, 6), darkWood);
  trowelGrip.rotation.x = Math.PI / 2;
  trowelGrip.position.set(-0.55, 0.025, 0.72);
  bonsaiArea.add(trowelBlade, trowelGrip);

  const vatCenterLocal = new THREE.Vector3(0.55, 0, 0.72);
  const vat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.28, 0.44, 16),
    createCelMaterial({ color: 0x2f5364, specularStrength: 0.65 })
  );
  vat.position.set(vatCenterLocal.x, 0.22, vatCenterLocal.z);
  vat.castShadow = true;
  addSilhouetteOutline(vat, { thickness: 0.011 });
  const vatWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.35, 16),
    createCelMaterial({ color: 0x4db5cf, transparent: true, opacity: 0.62, specularStrength: 0.8 })
  );
  vatWater.rotation.x = -Math.PI / 2;
  vatWater.position.set(vatCenterLocal.x, 0.41, vatCenterLocal.z);
  bonsaiArea.add(vat, vatWater);

  group.add(bonsaiArea);
  bonsaiArea.updateMatrixWorld(true);
  const goldfishVatWorld = vatCenterLocal.clone().applyMatrix4(bonsaiArea.matrixWorld);
  goldfishVatWorld.y = 0.34;

  // =========================================================================
  // 8.4 WATERFALL, STREAM, SHISHI-ODOSHI, TSUKUBAI, ARCHED BRIDGE & PLANK BRIDGE
  // =========================================================================
  const streamWaterMat = createCelMaterial({
    color: 0x5bc6e0,
    transparent: true,
    opacity: 0.78,
    specularStrength: 0.85,
    shininess: 60
  });

  // Slender Waterfall descending from High Terrace (2.8, 2.66, -4.18) -> Splash Basin (2.8, -0.05, -3.85)
  const fallCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.80, 2.66, -4.16),
    new THREE.Vector3(2.80, 1.85, -3.96),
    new THREE.Vector3(2.80, 0.85, -3.88),
    new THREE.Vector3(2.80, -0.05, -3.85)
  ]);
  const waterfallMesh = new THREE.Mesh(
    new THREE.TubeGeometry(fallCurve, 16, 0.085, 8, false),
    createCelMaterial({ color: 0xbaf2ff, transparent: true, opacity: 0.82, emissive: 0x7fd8f0, emissiveIntensity: 0.2 })
  );
  waterfallMesh.scale.z = 0.45;
  group.add(waterfallMesh);

  // Splash foam ring & framing rocks at base of waterfall
  const splashRing = new THREE.Mesh(
    new THREE.RingGeometry(0.10, 0.26, 14),
    createCelMaterial({ color: 0xeefcff, side: THREE.DoubleSide })
  );
  splashRing.rotation.x = -Math.PI / 2;
  splashRing.position.set(2.80, 0.01, -3.85);
  group.add(splashRing);

  // Continuous Stream Water Ribbon meandering down into Dessert Pond
  const streamPts = [];
  for (let i = 0; i <= 28; i++) {
    const sp = getStreamPoint(i / 28);
    streamPts.push(new THREE.Vector3(sp.x, -0.05, sp.y));
  }
  const streamCurve = new THREE.CatmullRomCurve3(streamPts);
  const streamTube = new THREE.Mesh(new THREE.TubeGeometry(streamCurve, 40, 0.34, 6, false), streamWaterMat);
  streamTube.scale.y = 0.08;
  streamTube.position.y = -0.03;
  group.add(streamTube);

  // Working Shishi-odoshi Bamboo Water Rocker (8.4 & 13.1 竹筒水器: 蓄水、翻倒、敲石、回位)
  const shishiPos = getStreamPoint(0.32); // around (2.42, -0.82)
  const shishiGroup = new THREE.Group();
  shishiGroup.position.set(shishiPos.x + 0.18, 0.02, shishiPos.y);
  for (const sz of [-0.14, 0.14]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.42, 6), bambooGreenMat);
    post.position.set(0, 0.21, sz);
    shishiGroup.add(post);
  }
  const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.48, 7), bambooGreenMat);
  feedPipe.position.set(0.28, 0.46, 0);
  feedPipe.rotation.z = 1.15;
  const strikeRock = createMossyRock({ rx: 0.16, ry: 0.11, rz: 0.14, seed: 404, rockMat: stoneMat, mossMat });
  strikeRock.position.set(0.26, 0.06, 0);
  shishiGroup.add(feedPipe, strikeRock);

  const shishiPivot = new THREE.Group();
  shishiPivot.position.set(0, 0.30, 0);
  const rockerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.64, 10), bambooGreenMat);
  rockerTube.rotation.z = Math.PI / 2;
  rockerTube.position.x = -0.04;
  addSilhouetteOutline(rockerTube, { thickness: 0.008 });
  shishiPivot.add(rockerTube);
  shishiGroup.add(shishiPivot);
  group.add(shishiGroup);

  // Stone Tsukubai Basin with Bamboo Ladle beside stream
  const tsukuPos = getStreamPoint(0.45);
  const tsukubai = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.24, 10), stoneMat);
  tsukubai.position.set(tsukuPos.x + 0.55, 0.12, tsukuPos.y);
  const tsukuWater = new THREE.Mesh(new THREE.CircleGeometry(0.18, 10), streamWaterMat);
  tsukuWater.rotation.x = -Math.PI / 2;
  tsukuWater.position.set(tsukuPos.x + 0.55, 0.245, tsukuPos.y);
  const tsukuLadle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 5), bambooDryMat);
  tsukuLadle.rotation.z = Math.PI / 2;
  tsukuLadle.position.set(tsukuPos.x + 0.55, 0.26, tsukuPos.y);
  group.add(tsukubai, tsukuWater, tsukuLadle);

  // Vermilion Arched Bridge (8.4 小拱桥漆成朱红色，桥下溪水流过)
  const bridgePt = getStreamPoint(0.745); // Z ~ +3.20
  const archBridge = new THREE.Group();
  archBridge.position.set(bridgePt.x, 0.02, bridgePt.y);
  const deckSegs = 12;
  const spanW = 1.95;
  for (let i = 0; i < deckSegs; i++) {
    const u = (i + 0.5) / deckSegs;
    const bx = (u - 0.5) * spanW;
    const by = Math.sin(u * Math.PI) * 0.42;
    const slope = Math.cos(u * Math.PI) * 0.58;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.88), vermilionMat);
    plank.position.set(bx, by + 0.05, 0);
    plank.rotation.z = slope;
    plank.castShadow = true;
    addInkEdges(plank, { opacity: 0.32 });
    archBridge.add(plank);
  }
  for (const rz of [-0.42, 0.42]) {
    const railPts = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      railPts.push(new THREE.Vector3((u - 0.5) * spanW, Math.sin(u * Math.PI) * 0.42 + 0.48, rz));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 14, 0.028, 7, false), vermilionMat);
    archBridge.add(rail);
    for (const uPost of [0.05, 0.5, 0.95]) {
      const postY = Math.sin(uPost * Math.PI) * 0.42;
      const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.48, 0.065), vermilionMat);
      bPost.position.set((uPost - 0.5) * spanW, postY + 0.24, rz);
      const giboshi = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), sharedMats.brass);
      giboshi.position.set((uPost - 0.5) * spanW, postY + 0.51, rz);
      archBridge.add(bPost, giboshi);
    }
  }
  group.add(archBridge);

  // Downstream Low Zig-Zag Yatsuhashi Wooden Plank Bridge (下游贴着水面的曲折木板桥)
  const zigPt = getStreamPoint(0.88);
  const plank1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.34), darkWood);
  plank1.position.set(zigPt.x - 0.22, 0.04, zigPt.y - 0.12);
  plank1.rotation.y = 0.24;
  const plank2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.34), darkWood);
  plank2.position.set(zigPt.x + 0.32, 0.04, zigPt.y + 0.08);
  plank2.rotation.y = -0.28;
  addInkEdges(plank1, { opacity: 0.35 });
  addInkEdges(plank2, { opacity: 0.35 });
  group.add(plank1, plank2);

  // Path-Turn Garden Stone Lanterns (8.5 几盏样式不同的石灯笼立在小径转弯的地方)
  const oribe1 = createStoneLantern('oribe', sharedMats);
  oribe1.position.set(-7.15, 0.04, 4.55);
  const oribe2 = createStoneLantern('oribe', sharedMats);
  oribe2.position.set(3.85, 0.04, 3.15);
  group.add(oribe1, oribe2);

  // =========================================================================
  // 8.6 RED-FELT BENCH, NODATE UMBRELLA, DANGO & ROASTING SWEET-POTATO LEAF PILE
  // =========================================================================
  const benchArea = new THREE.Group();
  benchArea.position.set(-0.85, 0.04, -2.55);
  benchArea.rotation.y = 0.12;

  const benchFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.62), darkWood);
  benchFrame.position.y = 0.38;
  const redCloth = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 0.66), redFeltMat);
  redCloth.position.y = 0.41;
  redCloth.castShadow = true;
  addInkEdges(redCloth, { opacity: 0.3 });
  // Red cloth skirt hanging over front/back edge
  const clothSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.68), redFeltMat);
  clothSkirt.position.y = 0.35;
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.06), darkWood);
      leg.position.set(lx, 0.19, lz);
      benchArea.add(leg);
    }
  }
  benchArea.add(benchFrame, clothSkirt, redCloth);

  // Plate of Dango Skewers + Two Teacups on the Red-Felt Bench (凳上放着一盘团子和两只茶杯)
  const dangoPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.02, 12), darkWood);
  dangoPlate.position.set(-0.18, 0.44, 0.04);
  benchArea.add(dangoPlate);
  const dangoColors = [0xf4a8b8, 0xf8f4ea, 0x8db664];
  for (let sk = 0; sk < 2; sk++) {
    for (let d = 0; d < 3; d++) {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 8, 6),
        createCelMaterial({ color: dangoColors[d] })
      );
      ball.position.set(-0.22 + d * 0.048, 0.47, 0.01 + sk * 0.055);
      benchArea.add(ball);
    }
  }
  for (const cx of [0.22, 0.38]) {
    const bCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.032, 0.065, 10),
      createCelMaterial({ color: 0xe9e2d2 })
    );
    bCup.position.set(cx, 0.46, -0.04);
    benchArea.add(bCup);
  }

  // Tall Vermilion Nodate Tea Umbrella beside Bench (旁边撑着一把朱红色的大伞)
  const nodatePole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 2.55, 8), darkWood);
  nodatePole.position.set(0.96, 1.26, -0.22);
  nodatePole.rotation.z = 0.06;
  nodatePole.castShadow = true;
  const nodateCanopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.36, 0.42, 24),
    createCelMaterial({ color: 0xd43026, translucency: 0.55, side: THREE.DoubleSide })
  );
  nodateCanopy.position.set(0.88, 2.42, -0.22);
  nodateCanopy.rotation.z = 0.06;
  nodateCanopy.castShadow = true;
  addSilhouetteOutline(nodateCanopy, { thickness: 0.014 });
  benchArea.add(nodatePole, nodateCanopy);
  group.add(benchArea);

  // Swept Leaf Pile Roasting Sweet Potatoes + Leaning Bamboo Broom (8.6 竹扫帚，落叶堆里煨着红薯，冒着一缕细烟)
  const pilePos = new THREE.Vector3(-2.45, 0.04, -1.85);
  const leafPile = new THREE.Group();
  leafPile.position.copy(pilePos);
  const mound = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.34, 12),
    createCelMaterial({ color: 0xde8e2c, rimStrength: 0.25 })
  );
  mound.position.y = 0.15;
  leafPile.add(mound);
  const pileGinkgo = createGinkgoLeafGeometry(0.45);
  const pileMaple = createMapleLeafGeometry(0.45);
  const goldM = createCelMaterial({ color: 0xf4be2e, side: THREE.DoubleSide });
  const redM = createCelMaterial({ color: 0xd94528, side: THREE.DoubleSide });
  for (let l = 0; l < 24; l++) {
    const la = (l / 24) * Math.PI * 2;
    const lr = 0.12 + rng() * 0.42;
    const lf = new THREE.Mesh(l % 3 === 0 ? pileMaple : pileGinkgo, l % 3 === 0 ? redM : goldM);
    lf.position.set(Math.cos(la) * lr, 0.26 - lr * 0.38, Math.sin(la) * lr);
    lf.rotation.set(-Math.PI / 2 + 0.4, la, rng() * 3);
    leafPile.add(lf);
  }
  // Roasting Sweet Potatoes peeking out of the warm leaf pile!
  const potatoMat = createCelMaterial({ color: 0x7b3346, emissive: 0x7c2d14, emissiveIntensity: 0.25 });
  for (let sp = 0; sp < 2; sp++) {
    const pota = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), potatoMat);
    pota.scale.set(1.7, 0.75, 0.85);
    pota.position.set(0.18 - sp * 0.24, 0.14, 0.22 + sp * 0.08);
    pota.rotation.y = sp * 0.9;
    leafPile.add(pota);
  }
  // Leaning Bamboo Broom resting against nearby stone/wall
  const broom = new THREE.Group();
  const bStick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 6), bambooDryMat);
  bStick.position.y = 0.76;
  const bBrush = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 8), createCelMaterial({ color: 0x9b7e4c }));
  bBrush.position.y = 0.22;
  broom.add(bStick, bBrush);
  broom.position.set(-0.55, 0.0, -0.45);
  broom.rotation.set(0.24, 0.3, -0.26);
  leafPile.add(broom);
  group.add(leafPile);

  // =========================================================================
  // 8.7 WOODEN PINWHEEL RACK & ROW OF JIZŌ STATUES IN RED BIBS & KNIT CAPS
  // =========================================================================
  const pinwheelRack = new THREE.Group();
  pinwheelRack.position.set(5.15, 0.03, 5.25);
  pinwheelRack.rotation.y = -0.52;
  for (const px of [-0.82, 0.82]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.48, 0.07), darkWood);
    post.position.set(px, 0.74, 0);
    post.castShadow = true;
    pinwheelRack.add(post);
  }

  const pinwheels = [];
  const pwPalette = [0xdd3b2b, 0xf4842c, 0xf5c838, 0xf8f4ec];
  for (let row = 0; row < 3; row++) {
    const ry = 0.48 + row * 0.38;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.04), darkWood);
    bar.position.y = ry;
    pinwheelRack.add(bar);
    for (let col = 0; col < 6; col++) {
      const cx = -0.62 + col * 0.248;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4), bambooDryMat);
      stem.position.set(cx, ry + 0.07, 0.03);
      pinwheelRack.add(stem);

      const rotor = new THREE.Group();
      rotor.position.set(cx, ry + 0.13, 0.045);
      for (let v = 0; v < 4; v++) {
        const vaneMat = createCelMaterial({
          color: pwPalette[(col + row + v) % pwPalette.length],
          side: THREE.DoubleSide
        });
        const vane = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.095, 3), vaneMat);
        const va = (v / 4) * Math.PI * 2;
        vane.position.set(Math.cos(va) * 0.045, Math.sin(va) * 0.045, 0);
        vane.rotation.z = va - Math.PI * 0.3;
        vane.rotation.y = 0.35;
        rotor.add(vane);
      }
      pinwheelRack.add(rotor);
      // Record world X order for sequential wind-gust startup!
      pinwheels.push({
        rotor,
        colIndex: col,
        rowIndex: row,
        angle: (col * 0.9 + row * 0.5) % 6.28,
        worldX: 5.15 + cx * 0.85
      });
    }
  }
  group.add(pinwheelRack);

  // Row of 4 Cute Jizō Stone Statues Wearing Red Bibs & Knit Caps + Coins, Oranges & Mini Pinwheel!
  const jizoRow = new THREE.Group();
  jizoRow.position.set(5.55, 0.03, 6.45);
  jizoRow.rotation.y = -0.48;
  const capColors = [0xd6392c, 0xe87b2e, 0xc9352b, 0xdd5836];
  for (let j = 0; j < 4; j++) {
    const jx = (j - 1.5) * 0.36;
    const jz = new THREE.Group();
    jz.position.x = jx;
    const jBody = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 10), stoneMat);
    jBody.position.y = 0.14;
    jBody.castShadow = true;
    const jHead = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), stoneMat);
    jHead.position.y = 0.35;
    addSilhouetteOutline(jHead, { thickness: 0.008 });
    const jBib = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.12, 8), redFeltMat);
    jBib.rotation.x = Math.PI;
    jBib.position.set(0, 0.25, 0.02);
    const jCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.096, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
      createCelMaterial({ color: capColors[j] })
    );
    jCap.position.y = 0.36;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), createCelMaterial({ color: capColors[j] }));
    pom.position.y = 0.46;
    jz.add(jBody, jHead, jBib, jCap, pom);

    // Offerings at their feet: orange, bronze coins, tiny pinwheel
    if (j % 2 === 0) {
      const org = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), createCelMaterial({ color: 0xf48220 }));
      org.position.set(0.04, 0.035, 0.15);
      jz.add(org);
    } else {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.008, 10), sharedMats.brass);
      coin.position.set(-0.03, 0.01, 0.15);
      jz.add(coin);
    }
    jizoRow.add(jz);
  }
  group.add(jizoRow);

  // =========================================================================
  // 9.5 MONUMENTAL SACRED GINKGO TREE (御神木: 注连绳、纸垂、满树金黄、厚厚一层落叶)
  // =========================================================================
  const ginkgoGroup = new THREE.Group();
  ginkgoGroup.position.set(-2.2, 2.66, -5.15);
  const barkMat = createCelMaterial({ color: 0x59402e, rimStrength: 0.22 });

  // Massive gnarled main trunk ascending to Y = 2.66 + 7.5 = 10.16 (twice studio ridge height!)
  const mainTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(0.08, 1.4, 0.10),
    new THREE.Vector3(-0.12, 3.0, 0.05),
    new THREE.Vector3(0.05, 4.6, -0.10),
    new THREE.Vector3(0.0, 6.2, 0.0)
  ]);
  const mainTrunk = new THREE.Mesh(new THREE.TubeGeometry(mainTrunkCurve, 22, 0.54, 10, false), barkMat);
  const gtPos = mainTrunk.geometry.attributes.position;
  for (let i = 0; i < gtPos.count; i++) {
    const u = Math.floor(i / 11) / 22;
    const c = mainTrunkCurve.getPoint(THREE.MathUtils.clamp(u, 0, 1));
    // Flared root buttress at bottom, tapering toward upper crown
    const flare = u < 0.18 ? 1.32 - u * 1.6 : 1.04 - u * 0.62;
    gtPos.setXYZ(
      i,
      c.x + (gtPos.getX(i) - c.x) * flare,
      gtPos.getY(i),
      c.z + (gtPos.getZ(i) - c.z) * flare
    );
  }
  mainTrunk.geometry.computeVertexNormals();
  mainTrunk.castShadow = true;
  addSilhouetteOutline(mainTrunk, { thickness: 0.018 });
  ginkgoGroup.add(mainTrunk);

  // Sacred Shimenawa + White Shide tied around the Ginkgo Trunk!
  const treeRope = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.065, 8, 20),
    createCelMaterial({ color: 0xdab96b, rimStrength: 0.25 })
  );
  treeRope.rotation.x = Math.PI / 2;
  treeRope.position.set(0.06, 1.45, 0.08);
  ginkgoGroup.add(treeRope);

  const trunkShimenawa = createShimenawa({
    width: 1.05,
    sag: 0.05,
    thickness: 0.05,
    shideCount: 4,
    strawMat: createCelMaterial({ color: 0xdab96b }),
    paperMat: createCelMaterial({ color: 0xfbf8f0, side: THREE.DoubleSide }),
    swayItems
  });
  trunkShimenawa.position.set(0.08, 1.42, 0.64);
  ginkgoGroup.add(trunkShimenawa);

  // Major spreading golden-crown branches (starting at Y_local >= 3.2 -> world Y >= 5.85 so never blocking studio/shrine!)
  const ginkgoBranches = [
    [[0, 3.3, 0], [-1.5, 4.3, 0.8], [-2.5, 5.1, 1.2]],
    [[0, 3.6, 0], [1.6, 4.5, 0.9], [2.6, 5.3, 1.3]],
    [[0, 3.9, 0], [-1.3, 5.1, -1.2], [-2.2, 5.8, -1.8]],
    [[0, 4.2, 0], [1.4, 5.3, -1.1], [2.3, 6.1, -1.6]],
    [[0, 4.8, 0], [-0.8, 6.2, 0.6], [-1.2, 6.9, 0.9]],
    [[0, 5.1, 0], [0.9, 6.4, -0.4], [1.1, 7.1, -0.6]]
  ];
  const crownNodes = [
    [0, 6.9, 0, 1.6],
    [-2.2, 5.1, 1.1, 1.35],
    [2.3, 5.3, 1.1, 1.35],
    [-1.9, 5.7, -1.5, 1.3],
    [2.0, 5.9, -1.4, 1.3],
    [-1.0, 6.5, 0.7, 1.25],
    [1.0, 6.6, -0.5, 1.25],
    [0.2, 5.2, 1.6, 1.15]
  ];
  for (const bPts of ginkgoBranches) {
    const bc = new THREE.CatmullRomCurve3(bPts.map((p) => new THREE.Vector3(...p)));
    const bm = new THREE.Mesh(new THREE.TubeGeometry(bc, 12, 0.16, 7, false), barkMat);
    bm.castShadow = true;
    ginkgoGroup.add(bm);
  }

  // Soft anime golden volume puffs + 1,100 Instanced Fan-Shaped Ginkgo Leaves for authentic silhouette!
  const ginkgoPuffMat = createCelMaterial({
    color: 0xf4be2a,
    translucency: 0.75,
    rimStrength: 0.42,
    windSway: 0.45
  });
  for (const [cx, cy, cz, cr] of crownNodes) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(cr * 0.78, 2), ginkgoPuffMat);
    puff.scale.y = 0.72;
    puff.position.set(cx, cy, cz);
    puff.castShadow = true;
    addSilhouetteOutline(puff, { thickness: 0.022, color: 0x6b4a18 });
    ginkgoGroup.add(puff);
  }

  const ginkgoLeafGeom = createGinkgoLeafGeometry(0.68);
  const ginkgoInstMat = createCelMaterial({
    color: 0xffcc33,
    translucency: 0.80,
    side: THREE.DoubleSide,
    windSway: 0.75
  });
  const ginkgoLeafCount = 950;
  const ginkgoInst = new THREE.InstancedMesh(ginkgoLeafGeom, ginkgoInstMat, ginkgoLeafCount);
  ginkgoInst.castShadow = true;
  const dummy = new THREE.Object3D();
  const cGoldA = new THREE.Color(0xffd23f);
  const cGoldB = new THREE.Color(0xeea61e);
  const leafCol = new THREE.Color();

  for (let i = 0; i < ginkgoLeafCount; i++) {
    const node = crownNodes[i % crownNodes.length];
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    const rr = node[3] * (0.55 + rng() * 0.55);
    dummy.position.set(
      node[0] + Math.sin(ph) * Math.cos(th) * rr,
      node[1] + Math.cos(ph) * rr * 0.72,
      node[2] + Math.sin(ph) * Math.sin(th) * rr
    );
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI * 2, rng() * Math.PI);
    dummy.scale.setScalar(0.8 + rng() * 0.5);
    dummy.updateMatrix();
    ginkgoInst.setMatrixAt(i, dummy.matrix);
    leafCol.copy(cGoldA).lerp(cGoldB, rng());
    ginkgoInst.setColorAt(i, leafCol);
  }
  ginkgoInst.instanceMatrix.needsUpdate = true;
  if (ginkgoInst.instanceColor) ginkgoInst.instanceColor.needsUpdate = true;
  ginkgoGroup.add(ginkgoInst);
  group.add(ginkgoGroup);

  // Thick Golden Carpet of Fallen Ginkgo Leaves under Sacred Ginkgo (9.5 树下铺着厚厚一层银杏叶)
  const carpetInst = new THREE.InstancedMesh(createGinkgoLeafGeometry(0.46), ginkgoInstMat, 220);
  for (let i = 0; i < 220; i++) {
    const onHigh = i < 120;
    const a = rng() * Math.PI * 2;
    const r = 0.45 + Math.sqrt(rng()) * (onHigh ? 2.1 : 2.6);
    const lx = onHigh ? -2.1 + Math.cos(a) * r : -1.5 + Math.cos(a) * r;
    const lz = onHigh ? -5.3 + Math.sin(a) * r * 0.7 : -2.6 + Math.sin(a) * r * 0.65;
    if (onHigh && (lx < -3.25 || lz > -4.3)) continue;
    dummy.position.set(lx, onHigh ? 2.71 : 0.11, lz);
    dummy.rotation.set(-Math.PI / 2 + (rng() - 0.5) * 0.25, 0, rng() * Math.PI * 2);
    dummy.scale.setScalar(0.85 + rng() * 0.45);
    dummy.updateMatrix();
    carpetInst.setMatrixAt(i, dummy.matrix);
  }
  carpetInst.instanceMatrix.needsUpdate = true;
  group.add(carpetInst);

  // =========================================================================
  // 8.8 AUTUMN MAPLE TREES, LEAFLESS PERSIMMON TREE, BAMBOO/CEDAR FORESTS & FLOWERS
  // =========================================================================
  // 4 Framing Momiji Maple Trees (深红、橙红深浅不一，高约画室檐口，种在底座角上和转角)
  const mapleLeafGeom = createMapleLeafGeometry(0.62);
  const mapleConfigs = [
    { x: -11.05, y: 0.02, z: 10.75, h: 3.55, colA: 0xd93824, colB: 0xf0652b },
    { x: 11.05, y: 0.02, z: 10.85, h: 3.70, colA: 0xc82b24, colB: 0xe64d28 },
    { x: 10.75, y: 1.05, z: 1.65, h: 3.45, colA: 0xe55326, colB: 0xf4842c },
    { x: -11.15, y: 0.02, z: 3.85, h: 3.35, colA: 0xcf3328, colB: 0xe8612c }
  ];

  mapleConfigs.forEach((mc) => {
    const mg = new THREE.Group();
    mg.position.set(mc.x, mc.y, mc.z);
    const tc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(mc.x > 0 ? -0.18 : 0.18, mc.h * 0.45, 0.08),
      new THREE.Vector3(mc.x > 0 ? -0.35 : 0.35, mc.h * 0.78, -0.10)
    ]);
    const tm = new THREE.Mesh(new THREE.TubeGeometry(tc, 12, 0.14, 7, false), barkMat);
    tm.castShadow = true;
    addSilhouetteOutline(tm, { thickness: 0.013 });
    mg.add(tm);

    const puffMat = createCelMaterial({
      color: mc.colA,
      translucency: 0.72,
      rimStrength: 0.38,
      windSway: 0.55
    });
    const mNodes = [
      [mc.x > 0 ? -0.35 : 0.35, mc.h * 0.86, 0, 0.88],
      [mc.x > 0 ? -0.95 : 0.95, mc.h * 0.72, -0.25, 0.74],
      [0.15, mc.h * 0.76, 0.65, 0.70]
    ];
    for (const [nx, ny, nz, nr] of mNodes) {
      const mp = new THREE.Mesh(new THREE.IcosahedronGeometry(nr * 0.74, 2), puffMat);
      mp.scale.y = 0.62;
      mp.position.set(nx, ny, nz);
      mp.castShadow = true;
      addSilhouetteOutline(mp, { thickness: 0.016, color: 0x561b18 });
      mg.add(mp);
    }

    const mInst = new THREE.InstancedMesh(
      mapleLeafGeom,
      createCelMaterial({ color: mc.colB, translucency: 0.78, side: THREE.DoubleSide, windSway: 0.8 }),
      140
    );
    for (let i = 0; i < 140; i++) {
      const nd = mNodes[i % mNodes.length];
      const a = rng() * Math.PI * 2;
      const el = (rng() - 0.5) * Math.PI;
      const rr = nd[3] * (0.5 + rng() * 0.55);
      dummy.position.set(
        nd[0] + Math.cos(a) * Math.cos(el) * rr,
        nd[1] + Math.sin(el) * rr * 0.65,
        nd[2] + Math.sin(a) * Math.cos(el) * rr
      );
      dummy.rotation.set(rng() * 3.14, rng() * 6.28, rng() * 3.14);
      dummy.scale.setScalar(0.75 + rng() * 0.45);
      dummy.updateMatrix();
      mInst.setMatrixAt(i, dummy.matrix);
    }
    mInst.instanceMatrix.needsUpdate = true;
    mg.add(mInst);
    group.add(mg);
  });

  // Leafless Persimmon Tree Hung with Bright Orange Persimmons behind Studio Right-Rear (-4.25, 0.02, -9.85)
  const persTree = new THREE.Group();
  persTree.position.set(-4.25, 0.02, -9.85);
  const pTrunkC = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.15, 1.6, 0.1),
    new THREE.Vector3(-0.08, 3.2, -0.05),
    new THREE.Vector3(0.12, 4.4, 0.1)
  ]);
  const pTrunkM = new THREE.Mesh(new THREE.TubeGeometry(pTrunkC, 14, 0.13, 7, false), barkMat);
  pTrunkM.castShadow = true;
  addSilhouetteOutline(pTrunkM, { thickness: 0.013 });
  persTree.add(pTrunkM);

  const persFruitMat = createCelMaterial({ color: 0xf26d21, rimStrength: 0.38 });
  const persBranches = [
    [[0.1, 2.2, 0.08], [-0.85, 2.95, 0.55], [-1.35, 3.35, 0.85]],
    [[0.05, 2.6, 0.04], [0.85, 3.4, 0.45], [1.35, 3.75, 0.72]],
    [[-0.04, 3.1, -0.04], [-0.75, 3.9, -0.55], [-1.15, 4.25, -0.82]],
    [[0.08, 3.5, 0.05], [0.65, 4.2, -0.45], [1.05, 4.55, -0.68]]
  ];
  for (const pb of persBranches) {
    const bc = new THREE.CatmullRomCurve3(pb.map((v) => new THREE.Vector3(...v)));
    persTree.add(new THREE.Mesh(new THREE.TubeGeometry(bc, 10, 0.05, 6, false), barkMat));
    for (let f = 1; f <= 5; f++) {
      const fp = bc.getPoint(0.25 + f * 0.14);
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.085, 9, 7), persFruitMat);
      fruit.scale.y = 0.82;
      fruit.position.set(fp.x + (rng() - 0.5) * 0.18, fp.y - 0.08, fp.z + (rng() - 0.5) * 0.18);
      addSilhouetteOutline(fruit, { thickness: 0.008 });
      persTree.add(fruit);
    }
  }
  group.add(persTree);

  // Rear Backdrop Bamboo Grove (竹林 behind Studio) & Cedar Forest (杉林 behind Shrine) + Layered Mist! (2.5 & 2.7)
  for (let i = 0; i < 18; i++) {
    const bx = -11.55 + i * 0.44 + (rng() - 0.5) * 0.15;
    const bz = -11.45 + (i % 2) * 0.55 + (rng() - 0.5) * 0.2;
    const bh = 5.4 + rng() * 1.4; // below ginkgo crown!
    const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, bh, 7), bambooGreenMat);
    culm.position.set(bx, bh * 0.5, bz);
    culm.rotation.z = (rng() - 0.5) * 0.08;
    culm.castShadow = true;
    group.add(culm);
    for (let lv = 0; lv < 3; lv++) {
      const tuft = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.65, 5),
        createCelMaterial({ color: 0x6ea04b, translucency: 0.5, windSway: 0.65 })
      );
      tuft.position.set(bx, bh - 0.4 - lv * 0.75, bz);
      group.add(tuft);
    }
  }

  // Cedar Forest along Rear-Right Shrine Edge (X in [+2.4 .. +11.6], Z ~ -11.35)
  const cedarFoliageMat = createCelMaterial({ color: 0x2f5a44, rimStrength: 0.25, windSway: 0.35 });
  for (let c = 0; c < 11; c++) {
    const cx = 2.4 + c * 0.90;
    const cz = -11.35 + (c % 2) * 0.35;
    const ch = 4.6 + (c % 3) * 0.65;
    const cTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, ch * 0.55, 7), barkMat);
    cTrunk.position.set(cx, HIGH_TERRACE_Y() + ch * 0.25, cz);
    cTrunk.castShadow = true;
    group.add(cTrunk);
    for (let tier = 0; tier < 3; tier++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.88 - tier * 0.18, 1.45, 7),
        cedarFoliageMat
      );
      cone.position.set(cx, HIGH_TERRACE_Y() + ch * 0.45 + tier * 0.85, cz);
      cone.castShadow = true;
      addSilhouetteOutline(cone, { thickness: 0.015, color: 0x1d3428 });
      group.add(cone);
    }
  }

  function HIGH_TERRACE_Y() {
    return 2.66;
  }

  // Soft Cel-Shaded Forest Mist Layers among the Rear Bamboo & Cedar Groves (2.7 林间有淡淡的雾气)
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xf4eee6,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mistBands = [
    [-7.6, 2.6, -10.85, 8.2, 1.6],
    [-7.2, 3.8, -11.25, 8.6, 1.8],
    [6.8, 4.3, -10.95, 9.4, 1.7],
    [7.2, 5.4, -11.35, 9.2, 1.8]
  ];
  const mistMeshes = [];
  mistBands.forEach(([mx, my, mz, mw, mh], idx) => {
    const mPlane = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), mistMat);
    mPlane.position.set(mx, my, mz);
    mPlane.renderOrder = 2;
    group.add(mPlane);
    mistMeshes.push({ mesh: mPlane, baseX: mx, phase: idx * 1.4 });
  });

  // Red Spider Lilies (彼岸花) along Both Sides of Sandō Steps & Stream Banks! (8.8)
  const lilyRedMat = createCelMaterial({ color: 0xe62929, translucency: 0.55, windSway: 0.65 });
  const lilySpots = [
    [6.25, 0.08, 3.45],
    [9.35, 0.08, 3.30],
    [6.20, 0.85, 1.15],
    [9.38, 1.35, -0.35],
    [6.22, 1.95, -1.95],
    [3.05, 0.06, -1.65],
    [1.65, 0.06, 0.85],
    [2.35, 0.06, 2.15]
  ];
  for (const [lx, ly, lz] of lilySpots) {
    const clump = new THREE.Group();
    clump.position.set(lx, ly, lz);
    for (let s = 0; s < 4; s++) {
      const sa = (s / 4) * Math.PI * 2 + rng();
      const sr = 0.08 + rng() * 0.12;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.34, 5), bambooGreenMat);
      stalk.position.set(Math.cos(sa) * sr, 0.17, Math.sin(sa) * sr);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), lilyRedMat);
      crown.scale.y = 0.55;
      crown.position.set(Math.cos(sa) * sr, 0.35, Math.sin(sa) * sr);
      clump.add(stalk, crown);
    }
    group.add(clump);
  }

  // Pink Camellia Bushes (山茶) & Red-Berried Nandina (南天竹) along Bamboo Fence (8.8)
  const camelliaBushMat = createCelMaterial({ color: 0x356436 });
  const camelliaPinkMat = createCelMaterial({ color: 0xf07c96, translucency: 0.45 });
  for (const cx of [-10.4, -5.2]) {
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), camelliaBushMat);
    bush.scale.y = 0.78;
    bush.position.set(cx, 0.32, 11.05);
    addSilhouetteOutline(bush, { thickness: 0.012 });
    group.add(bush);
    for (let b = 0; b < 6; b++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), camelliaPinkMat);
      const ba = b * 1.1;
      fl.position.set(cx + Math.cos(ba) * 0.34, 0.35 + (b % 2) * 0.12, 11.05 + Math.sin(ba) * 0.32);
      group.add(fl);
    }
  }
  // Nandina with bright red berry clusters
  const nandina = new THREE.Group();
  nandina.position.set(-7.35, 0.03, 10.95);
  for (let n = 0; n < 5; n++) {
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.68, 5), bambooGreenMat);
    cane.position.set((n - 2) * 0.07, 0.34, (n % 2) * 0.06);
    const berries = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), redFeltMat);
    berries.position.set((n - 2) * 0.08, 0.68, (n % 2) * 0.07);
    nandina.add(cane, berries);
  }
  group.add(nandina);

  // Backlit White-Plumed Pampas Grass Clusters around Pond & Slopes (8.8 & 13.3 芒草，穗子在逆光里发白；阵风时成片伏倒)
  const plumeMat = createCelMaterial({
    color: 0xf7f0df,
    translucency: 0.90,
    rimStrength: 0.55
  });
  const pampasSpots = [
    [-4.35, 0.04, 6.95],
    [-4.05, 0.04, 6.35],
    [3.65, 0.04, 8.25],
    [3.95, 0.04, 7.55],
    [0.95, 0.06, -3.55],
    [-3.55, 0.05, -2.95]
  ];
  const pampasPlumes = [];
  pampasSpots.forEach(([px, py, pz], idx) => {
    const clumpPivot = new THREE.Group();
    clumpPivot.position.set(px, py, pz);
    for (let s = 0; s < 7; s++) {
      const stalkGroup = new THREE.Group();
      const sa = (s / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.68, 5), bambooGreenMat);
      blade.position.y = 0.34;
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.38, 6), plumeMat);
      plume.position.y = 0.78;
      stalkGroup.rotation.set(Math.sin(sa) * 0.22, 0, Math.cos(sa) * 0.22);
      stalkGroup.add(blade, plume);
      clumpPivot.add(stalkGroup);
    }
    group.add(clumpPivot);
    pampasPlumes.push({ obj: clumpPivot, worldX: px, phase: idx * 0.75 });
  });

  return {
    group,
    shishiPivot,
    shishiTipWorld: new THREE.Vector3(shishiPos.x + 0.46, 0.36, shishiPos.y),
    pinwheels,
    pampasPlumes,
    mistMeshes,
    goldfishVatWorld,
    smokeSource: new THREE.Vector3(pilePos.x, pilePos.y + 0.30, pilePos.z)
  };
}
