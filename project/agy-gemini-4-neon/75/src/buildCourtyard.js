import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG, getCourtyardHeight, getStreamCenterX } from './config.js';
import { createToonMaterial, createToonMesh, TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the Scenic Japanese Courtyard & Water Features (Section 8):
 * - 8.2 Garden Gate (roofed wooden gate), Bamboo Fence, Vintage Red Postbox, Leaning Bicycle with wrapped bouquet, Stone Well with pulley & bucket, Flagstone & Stepping Stone path linking Gate -> Atelier -> Pond -> Bridge -> Sando!
 * - 8.3 Stepped Wooden Bonsai Rack (pine, maple & kokedama) + Chrysanthemum Stand (yellow/white/purple rows) + Large Ceramic Goldfish Jar
 * - 8.4 Small Waterfall from terrace, Pebble-lined Stream, Animated Bamboo Shishi-odoshi, Stone Tsukubai with ladle, Vermilion Arched Bridge & Downstream Zigzag Wooden Plank Bridge
 * - 8.5 Karesansui Zen Dry Garden (raked white sand, 4 moss-footed zen stones, fallen maple leaves, leaning bamboo rake) + Curved-path Stone Lanterns
 * - 8.6 Red-Felt Bench & Vermilion Parasol under Sacred Ginkgo (dango plate & teacups) + Fallen Leaf Pile with roasting sweet potatoes, rising smoke & bamboo broom
 * - 8.7 Pinwheel Wooden Rack (18 colorful spinning paper pinwheels) + Row of 4 Jizo Stone Statues in red bibs & knit hats with coins, mandarins & tiny pinwheels
 */
export function buildCourtyard(scene, textures) {
  const rng = createRNG(80875);
  const root = new THREE.Group();
  root.name = 'courtyardScenes';

  // Shared Materials
  const woodDarkMat = createToonMaterial({ color: PALETTE.woodDark, rimStrength: 0.18 });
  const woodMidMat = createToonMaterial({ color: PALETTE.woodMid, rimStrength: 0.2 });
  const woodWarmMat = createToonMaterial({ color: PALETTE.woodWarm, rimStrength: 0.22 });
  const roofMat = createToonMaterial({ color: PALETTE.roofTile, specStrength: 0.3, rimStrength: 0.26 });
  const bambooMat = createToonMaterial({ color: 0x8ea459, rimStrength: 0.22 });
  const bambooDryMat = createToonMaterial({ color: 0xb79b60, rimStrength: 0.2 });
  const stoneLightMat = createToonMaterial({ color: PALETTE.stoneLight, rimStrength: 0.18, komorebi: 0.55 });
  const stoneMidMat = createToonMaterial({ color: PALETTE.stoneMid, rimStrength: 0.2 });
  const stoneDarkMat = createToonMaterial({ color: PALETTE.stoneDark, rimStrength: 0.18 });
  const vermMat = createToonMaterial({ color: PALETTE.vermilion, specStrength: 0.28, rimStrength: 0.3 });
  const redFeltMat = createToonMaterial({ color: PALETTE.redFelt, rimStrength: 0.24 });
  const mossMat = createToonMaterial({ color: PALETTE.mossLight, rimStrength: 0.22 });
  const terracottaMat = createToonMaterial({ color: 0xc26942, rimStrength: 0.2 });

  // =========================================================================
  // 8.2 GARDEN GATE, BAMBOO FENCE, RED POSTBOX, BICYCLE, STONE WELL & PATHS
  // =========================================================================
  const gateX = DIORAMA.GATE_POS.x; // -8.4
  const gateZ = DIORAMA.GATE_POS.z; // 10.6
  const gateGroup = new THREE.Group();
  gateGroup.name = 'gardenGate';
  gateGroup.position.set(gateX, 0.02, gateZ);

  // Two stout wooden gate pillars + tiled gable mini-roof + half-open slatted wooden gate leaves
  for (const sx of [-0.95, 0.95]) {
    const post = createToonMesh(new THREE.BoxGeometry(0.18, 2.38, 0.18), woodDarkMat, { outline: 0.014 });
    post.position.set(sx, 1.19, 0);
    gateGroup.add(post);
  }
  const gBeam = createToonMesh(new THREE.BoxGeometry(2.38, 0.16, 0.22), woodDarkMat, { outline: 0.012 });
  gBeam.position.y = 2.26;
  gateGroup.add(gBeam);
  // Pitched dark tile gate roof
  for (const side of [-1, 1]) {
    const slope = createToonMesh(new THREE.BoxGeometry(2.72, 0.12, 0.88), roofMat, { outline: 0.014 });
    slope.position.set(0, 2.58, side * 0.36);
    slope.rotation.x = side * 0.42;
    gateGroup.add(slope);
  }
  const gRidge = createToonMesh(new THREE.BoxGeometry(2.8, 0.16, 0.18), roofMat, { outline: 0.012 });
  gRidge.position.y = 2.82;
  gateGroup.add(gRidge);

  // Open welcoming wooden gate doors
  for (const side of [-1, 1]) {
    const dg = new THREE.Group();
    dg.position.set(side * 0.88, 0, 0);
    dg.rotation.y = side * -1.08;
    const leaf = createToonMesh(new THREE.BoxGeometry(0.84, 1.48, 0.07), woodWarmMat, { outline: 0.01 });
    leaf.position.set(-side * 0.42, 0.78, 0);
    dg.add(leaf);
    gateGroup.add(dg);
  }
  root.add(gateGroup);

  // Bamboo Fence (竹篱) flanking the Garden Gate along the front-left border
  const buildFenceSeg = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const fg = new THREE.Group();
    fg.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
    fg.rotation.y = -Math.atan2(dz, dx);
    const stakes = Math.max(4, Math.floor(len / 0.14));
    for (let i = 0; i < stakes; i++) {
      const lx = -len / 2 + (i + 0.5) * (len / stakes);
      const st = createToonMesh(new THREE.CylinderGeometry(0.036, 0.04, 1.18, 6), bambooDryMat, { castShadow: false });
      st.position.set(lx, 0.59, 0);
      fg.add(st);
    }
    for (const ry of [0.35, 0.92]) {
      const rail = createToonMesh(new THREE.CylinderGeometry(0.038, 0.038, len, 6), bambooMat, { outline: 0.008 });
      rail.rotation.z = Math.PI / 2;
      rail.position.y = ry;
      fg.add(rail);
    }
    root.add(fg);
  };
  buildFenceSeg(-11.55, 10.6, gateX - 0.98, gateZ);
  buildFenceSeg(gateX + 0.98, gateZ, -5.85, 10.6);
  buildFenceSeg(-11.55, 10.6, -11.55, 3.2);

  // Vintage Red Japanese Postbox (红色老邮筒) right beside the Gate pillar!
  const postbox = new THREE.Group();
  postbox.name = 'redPostbox';
  postbox.position.set(gateX + 1.48, 0.04, gateZ + 0.46);
  postbox.add(createToonMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 10), createToonMaterial({ color: 0x333038 }), { outline: 0.01 }).translateY(0.36));
  const pbCyl = createToonMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 14), createToonMaterial({ color: 0xd92c28, specStrength: 0.45, rimStrength: 0.3 }), { outline: 0.014 });
  pbCyl.position.y = 1.02;
  postbox.add(pbCyl);
  const pbCap = createToonMesh(new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), createToonMaterial({ color: 0xd92c28, specStrength: 0.45 }), { outline: 0.012 });
  pbCap.position.y = 1.34;
  postbox.add(pbCap);
  const slot = createToonMesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), createToonMaterial({ color: 0x1e1a20 }));
  slot.position.set(0, 1.18, 0.22);
  postbox.add(slot);
  root.add(postbox);

  // Leaning Vintage Bicycle (旧自行车) with Wrapped Flower Bouquet in Front Basket!
  const bike = new THREE.Group();
  bike.name = 'vintageBicycle';
  bike.position.set(gateX - 1.92, 0.04, gateZ + 0.38);
  bike.rotation.set(-0.14, 0.16, 0);
  const bikeFrameMat = createToonMaterial({ color: 0x43747c, specStrength: 0.48, rimStrength: 0.28 });
  const tireMat = createToonMaterial({ color: 0x2a2730 });
  const wheelGeo = new THREE.TorusGeometry(0.34, 0.036, 8, 20);
  for (const wx of [-0.56, 0.56]) {
    const wh = createToonMesh(wheelGeo, tireMat, { outline: 0.008 });
    wh.position.set(wx, 0.36, 0);
    bike.add(wh);
    const hub = createToonMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8), createToonMaterial({ color: 0xd2dae2 }));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, 0.36, 0);
    bike.add(hub);
  }
  const addTube = (p1, p2, r = 0.022) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const m = createToonMesh(new THREE.CylinderGeometry(r, r, dir.length(), 6), bikeFrameMat, { outline: 0.006 });
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bike.add(m);
  };
  addTube(new THREE.Vector3(-0.56, 0.36, 0), new THREE.Vector3(-0.12, 0.82, 0));
  addTube(new THREE.Vector3(-0.12, 0.82, 0), new THREE.Vector3(0.42, 0.92, 0));
  addTube(new THREE.Vector3(0.56, 0.36, 0), new THREE.Vector3(0.4, 1.06, 0));
  addTube(new THREE.Vector3(-0.12, 0.82, 0), new THREE.Vector3(-0.08, 0.42, 0));
  addTube(new THREE.Vector3(-0.08, 0.42, 0), new THREE.Vector3(0.42, 0.92, 0));
  // Saddle & Handlebars
  const saddle = createToonMesh(new THREE.BoxGeometry(0.24, 0.06, 0.14), woodDarkMat, { outline: 0.007 });
  saddle.position.set(-0.16, 0.92, 0);
  bike.add(saddle);
  const hbar = createToonMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 6), createToonMaterial({ color: 0xd0d8e0 }));
  hbar.rotation.x = Math.PI / 2;
  hbar.position.set(0.38, 1.06, 0);
  bike.add(hbar);
  // Wicker basket + Wrapped Autumn Bouquet!
  const bsk = createToonMesh(new THREE.BoxGeometry(0.28, 0.24, 0.32), createToonMaterial({ color: 0xb68a4d }), { outline: 0.008 });
  bsk.position.set(0.58, 0.88, 0);
  bike.add(bsk);
  const wrapCone = createToonMesh(new THREE.ConeGeometry(0.13, 0.3, 8), createToonMaterial({ color: 0xd8b482 }), { outline: 0.007 });
  wrapCone.rotation.z = -0.35;
  wrapCone.position.set(0.62, 1.02, 0);
  bike.add(wrapCone);
  for (const [bx, by, bz, bc] of [[0.66, 1.14, 0.05, 0xe84852], [0.7, 1.12, -0.05, 0xf7b03b], [0.62, 1.17, 0, 0x7b56c4]]) {
    bike.add(createToonMesh(new THREE.SphereGeometry(0.065, 7, 6), createToonMaterial({ color: bc }), { castShadow: false }).translateX(bx).translateY(by).translateZ(bz));
  }
  root.add(bike);

  // Stone Well with Wooden Lid, Timber Pulley Frame (辘轳) & Wooden Bucket just inside Gate!
  const well = new THREE.Group();
  well.name = 'stoneWell';
  well.position.set(-10.35, 0.04, 7.65);
  well.add(createToonMesh(new THREE.CylinderGeometry(0.76, 0.82, 0.72, 12), stoneMidMat, { outline: 0.016 }).translateY(0.36));
  well.add(createToonMesh(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 12), stoneLightMat, { outline: 0.012 }).translateY(0.74));
  // Half wooden cover lid
  const wellLid = createToonMesh(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 10, 1, false, 0, Math.PI), woodWarmMat, { outline: 0.008 });
  wellLid.position.y = 0.81;
  well.add(wellLid);
  // Dark water surface inside open half of well
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(0.62, 12), createToonMaterial({ color: 0x285674 }));
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 0.65;
  well.add(wellWater);
  // Pulley frame + pitched little shingle roof + hanging rope
  for (const sx of [-0.66, 0.66]) {
    well.add(createToonMesh(new THREE.BoxGeometry(0.11, 1.48, 0.11), woodDarkMat, { outline: 0.01 }).translateX(sx).translateY(1.46));
  }
  const crossB = createToonMesh(new THREE.BoxGeometry(1.56, 0.11, 0.11), woodDarkMat, { outline: 0.01 });
  crossB.position.y = 2.15;
  well.add(crossB);
  const pulleyWheel = createToonMesh(new THREE.TorusGeometry(0.15, 0.035, 7, 14), woodWarmMat, { outline: 0.008 });
  pulleyWheel.position.y = 1.98;
  well.add(pulleyWheel);
  well.add(createToonMesh(new THREE.CylinderGeometry(0.015, 0.015, 1.32, 5), createToonMaterial({ color: 0xcab07b }), { castShadow: false }).translateY(1.32));
  for (const side of [-1, 1]) {
    const wr = createToonMesh(new THREE.BoxGeometry(1.75, 0.08, 0.62), woodMidMat, { outline: 0.01 });
    wr.position.set(0, 2.38, side * 0.24);
    wr.rotation.x = side * 0.44;
    well.add(wr);
  }
  // Wooden water bucket sitting right beside the stone well!
  const bucket = createToonMesh(new THREE.CylinderGeometry(0.21, 0.17, 0.32, 10), woodWarmMat, { outline: 0.01 });
  bucket.position.set(0.95, 0.16, 0.42);
  well.add(bucket);
  root.add(well);

  // Continuous Garden Path: Long Flagstone Slabs from Gate -> Stepping Stones to Engawa -> Branch behind Pond -> Over Arched Bridge -> Joining Sando!
  // 1) Long rectangular flagstones inward from gate
  for (let i = 0; i < 7; i++) {
    const z = 10.15 - i * 0.82;
    const slab = createToonMesh(new THREE.BoxGeometry(1.32, 0.09, 0.64), stoneLightMat, { castShadow: false, receiveShadow: true, outline: 0.009 });
    slab.position.set(gateX + 0.15 + Math.sin(i * 0.4) * 0.14, 0.05, z);
    root.add(slab);
  }
  // 2) Stepping stones (飞石) embedded in moss from flagstone end up to Atelier stepping stone AND curving right across the pond & arched bridge into Sando!
  const steppingStones = [
    // To Atelier front steps
    [-8.15, 4.35, 0.44], [-8.0, 3.45, 0.42], [-7.88, 2.65, 0.46],
    // Branch right from Atelier veranda toward Pond Lime-Stepping-Stones & Arched Bridge
    [-6.65, 2.35, 0.4], [-5.65, 3.15, 0.42], [-4.72, 3.95, 0.44], [-3.85, 4.78, 0.45],
    [-3.18, 5.72, 0.42], // Meets first Lime Stepping Stone on pond!
    // Main upper branch along pond back -> Arched Bridge -> Pinwheel Junction -> Sando!
    [-3.95, 3.65, 0.42], [-2.95, 2.95, 0.45], [-1.95, 2.32, 0.44], [-1.02, 1.72, 0.42], [-0.18, 1.32, 0.42],
    // East of Arched Bridge heading cleanly into the Sando between Torii & Stairs!
    [2.05, 1.48, 0.44], [2.98, 2.15, 0.42], [3.82, 2.92, 0.44], [4.62, 3.72, 0.42], [5.48, 4.55, 0.45], [6.28, 5.15, 0.42],
    // Connecting pond east shore (after lime stepping stones) back to path
    [1.82, 5.72, 0.42], [2.65, 5.25, 0.42], [3.55, 4.75, 0.42],
  ];
  for (const [sx, sz, sr] of steppingStones) {
    const sy = Math.max(0.04, getCourtyardHeight(sx, sz) + 0.03);
    const st = createToonMesh(new THREE.CylinderGeometry(sr, sr * 1.08, 0.11, 8), stoneLightMat, { castShadow: false, receiveShadow: true, outline: 0.009 });
    st.scale.set(1.12, 1, 0.85);
    st.rotation.y = rng() * Math.PI;
    st.position.set(sx, sy, sz);
    root.add(st);
  }

  // =========================================================================
  // 8.3 STEPPED BONSAI RACK, CHRYSANTHEMUM STAND & LARGE GOLDFISH CERAMIC JAR
  // =========================================================================
  const bonsaiRack = new THREE.Group();
  bonsaiRack.name = 'bonsaiRack';
  bonsaiRack.position.set(-9.85, 0.04, 2.75);
  bonsaiRack.rotation.y = 0.22;
  // 3 stepped timber shelves
  for (let tier = 0; tier < 3; tier++) {
    const sh = createToonMesh(new THREE.BoxGeometry(1.85, 0.07, 0.42), woodMidMat, { outline: 0.01 });
    sh.position.set(0, 0.34 + tier * 0.34, -0.38 + tier * 0.38);
    bonsaiRack.add(sh);
    for (const lx of [-0.82, 0.82]) {
      const leg = createToonMesh(new THREE.BoxGeometry(0.07, 0.34 + tier * 0.34, 0.07), woodDarkMat);
      leg.position.set(lx, (0.34 + tier * 0.34) / 2, -0.38 + tier * 0.38);
      bonsaiRack.add(leg);
    }
  }
  // Miniature Pine bonsai, Red Maple bonsai & Kokedama moss balls on the shelves!
  const addBonsai = (bx, by, bz, kind) => {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    if (kind === 'kokedama') {
      bg.add(createToonMesh(new THREE.SphereGeometry(0.11, 9, 8), mossMat, { outline: 0.008 }).translateY(0.1));
      const stem = createToonMesh(new THREE.CylinderGeometry(0.015, 0.02, 0.22, 5), woodDarkMat);
      stem.position.y = 0.24;
      bg.add(stem);
      bg.add(createToonMesh(new THREE.DodecahedronGeometry(0.1, 0), createToonMaterial({ color: 0x5f9442 }), { castShadow: false }).translateY(0.36));
    } else {
      bg.add(createToonMesh(new THREE.BoxGeometry(0.32, 0.11, 0.24), createToonMaterial({ color: kind === 'pine' ? 0x3b4e68 : 0x824436 }), { outline: 0.008 }).translateY(0.055));
      const tr = createToonMesh(new THREE.CylinderGeometry(0.025, 0.042, 0.28, 6), woodDarkMat);
      tr.position.set(-0.02, 0.22, 0);
      tr.rotation.z = 0.24;
      bg.add(tr);
      const col = kind === 'pine' ? PALETTE.pineGreen : PALETTE.mapleMid;
      for (const [cx, cy, cz, cr] of [[0.04, 0.36, 0, 0.14], [-0.1, 0.3, 0.04, 0.1], [0.14, 0.28, -0.04, 0.11]]) {
        const pad = createToonMesh(new THREE.DodecahedronGeometry(cr, 1), createToonMaterial({ color: col, translucency: 0.25 }), { outline: 0.007 });
        pad.scale.set(1.25, 0.55, 1.1);
        pad.position.set(cx, cy, cz);
        bg.add(pad);
      }
    }
    bonsaiRack.add(bg);
  };
  addBonsai(-0.52, 0.38, -0.38, 'pine');
  addBonsai(0.38, 0.38, -0.38, 'maple');
  addBonsai(-0.48, 0.72, 0, 'kokedama');
  addBonsai(0.08, 0.72, 0, 'pine');
  addBonsai(0.58, 0.72, 0, 'kokedama');
  addBonsai(-0.35, 1.06, 0.38, 'maple');
  addBonsai(0.35, 1.06, 0.38, 'pine');
  root.add(bonsaiRack);

  // Chrysanthemum Stand (菊花台) flanking the right side of Atelier steps: Yellow, White, Purple rows!
  const kikuStand = new THREE.Group();
  kikuStand.name = 'chrysanthemumStand';
  kikuStand.position.set(-5.05, 0.04, 2.38);
  kikuStand.rotation.y = -0.18;
  const kikuColors = [0xf5c82e, 0xfaf5eb, 0x8f56ba];
  for (let row = 0; row < 2; row++) {
    const bench = createToonMesh(new THREE.BoxGeometry(1.95, 0.07, 0.44), woodWarmMat, { outline: 0.01 });
    bench.position.set(0, 0.26 + row * 0.32, row * -0.45);
    kikuStand.add(bench);
    for (let i = 0; i < 6; i++) {
      const px = -0.78 + i * 0.31;
      const py = 0.3 + row * 0.32;
      const pz = row * -0.45;
      const pot = createToonMesh(new THREE.CylinderGeometry(0.11, 0.085, 0.18, 9), terracottaMat, { outline: 0.007 });
      pot.position.set(px, py + 0.09, pz);
      kikuStand.add(pot);
      // Lush leafy stem + oversized vibrant chrysanthemum bloom
      kikuStand.add(createToonMesh(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 7), mossMat, { castShadow: false }).translateX(px).translateY(py + 0.22).translateZ(pz));
      const col = kikuColors[Math.floor(i / 2)];
      const bloom = createToonMesh(new THREE.IcosahedronGeometry(0.125, 1), createToonMaterial({ color: col, translucency: 0.35, rimStrength: 0.28 }), { outline: 0.008 });
      bloom.scale.set(1.1, 0.72, 1.1);
      bloom.position.set(px, py + 0.33, pz);
      kikuStand.add(bloom);
    }
  }
  root.add(kikuStand);

  // Large Glazed Ceramic Goldfish Water Jar (大陶缸) beside the stands!
  const jarPos = new THREE.Vector3(-6.32, 0.04, 3.22);
  const gfJar = createToonMesh(
    new THREE.CylinderGeometry(0.46, 0.34, 0.56, 14),
    createToonMaterial({ color: 0x3b586e, specStrength: 0.52, rimStrength: 0.26 }),
    { name: 'goldfishJar', outline: 0.014 }
  );
  gfJar.position.set(jarPos.x, 0.32, jarPos.z);
  root.add(gfJar);
  const gfWater = createToonMesh(
    new THREE.CircleGeometry(0.4, 14),
    createToonMaterial({ color: 0x4ebce0, transparent: true, opacity: 0.72, specStrength: 0.65 }),
    { castShadow: false }
  );
  gfWater.rotation.x = -Math.PI / 2;
  gfWater.position.set(jarPos.x, 0.56, jarPos.z);
  root.add(gfWater);
  // Spare terracotta pots & garden trowel by jar feet
  const sparePot = createToonMesh(new THREE.CylinderGeometry(0.13, 0.09, 0.18, 9), terracottaMat, { outline: 0.008 });
  sparePot.position.set(-6.92, 0.13, 3.35);
  root.add(sparePot);

  // =========================================================================
  // 8.4 WATERFALL, STREAM, SHISHI-ODOSHI, TSUKUBAI & BRIDGES
  // =========================================================================
  // Animated flowing water shader shared by Waterfall & Stream
  const streamFlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uCloudCenter: TOON_UNIFORMS.uCloudCenter,
      uCloudRadius: TOON_UNIFORMS.uCloudRadius,
      uCloudStrength: TOON_UNIFORMS.uCloudStrength,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec2 uCloudCenter;
      uniform float uCloudRadius;
      uniform float uCloudStrength;
      void main() {
        vec2 cDelta = (vWorldPos.xz - uCloudCenter) / vec2(uCloudRadius * 1.25, uCloudRadius * 0.88);
        float sunVis = 1.0 - (1.0 - smoothstep(0.42, 1.08, length(cDelta))) * uCloudStrength * 0.6;
        float flow = fract(vUv.y * 5.0 - uTime * 0.95);
        float ribbon1 = step(0.68, sin(vUv.x * 14.0 + flow * 6.283) * 0.5 + 0.5);
        float foam = smoothstep(0.08, 0.0, abs(vUv.x - 0.5) - 0.34);
        vec3 base = vec3(0.24, 0.74, 0.92);
        vec3 hi = vec3(0.84, 0.98, 1.0);
        vec3 col = mix(base, hi, clamp(ribbon1 * 0.55 + foam * 0.6, 0.0, 1.0)) * mix(0.75, 1.0, sunVis);
        gl_FragColor = vec4(col, 0.74);
      }
    `,
  });

  // Small Waterfall dropping from Terrace lip (1.85, 3.2, -3.95) down to Stream head (1.85, -0.12, -3.55)
  const wfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(DIORAMA.WATERFALL_X, DIORAMA.TERRACE_Y + 0.04, DIORAMA.WATERFALL_Z),
    new THREE.Vector3(DIORAMA.WATERFALL_X, DIORAMA.TERRACE_Y - 0.65, DIORAMA.WATERFALL_Z + 0.25),
    new THREE.Vector3(DIORAMA.WATERFALL_X, 1.4, DIORAMA.WATERFALL_Z + 0.38),
    new THREE.Vector3(DIORAMA.WATERFALL_X, -0.15, DIORAMA.WATERFALL_Z + 0.46),
  ]);
  const waterfallMesh = new THREE.Mesh(new THREE.TubeGeometry(wfCurve, 18, 0.14, 8, false), streamFlowMat);
  waterfallMesh.scale.set(1.45, 1, 0.45);
  waterfallMesh.name = 'terraceWaterfall';
  root.add(waterfallMesh);
  // Foamy white splash ring at foot of waterfall
  const wfSplash = createToonMesh(
    new THREE.TorusGeometry(0.32, 0.06, 6, 14),
    createToonMaterial({ color: 0xecfaff, transparent: true, opacity: 0.78 }),
    { castShadow: false }
  );
  wfSplash.rotation.x = Math.PI / 2;
  wfSplash.position.set(DIORAMA.WATERFALL_X, -0.1, DIORAMA.WATERFALL_Z + 0.48);
  root.add(wfSplash);

  // Winding Clear Stream ribbon flowing cleanly from Waterfall (Z=-3.7) to Pond back edge (Z=+4.9)
  const streamSegs = 36;
  const streamVerts = [];
  const streamUvs = [];
  const streamIdx = [];
  for (let i = 0; i <= streamSegs; i++) {
    const t = i / streamSegs;
    const z = -3.7 + t * 8.65;
    const cx = getStreamCenterX(z);
    const halfW = 0.56 + 0.16 * Math.sin(t * Math.PI);
    const y = -0.12 + t * 0.14; // Smoothly meets pond water level WY=+0.04!
    streamVerts.push(cx - halfW, y, z);
    streamVerts.push(cx + halfW, y, z);
    streamUvs.push(0, t * 2.2, 1, t * 2.2);
    if (i < streamSegs) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      streamIdx.push(a, c, b, b, c, d);
    }
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(streamVerts, 3));
  streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(streamUvs, 2));
  streamGeo.setIndex(streamIdx);
  streamGeo.computeVertexNormals();
  const streamMesh = new THREE.Mesh(streamGeo, streamFlowMat);
  streamMesh.name = 'courtyardStream';
  root.add(streamMesh);

  // Smooth river pebbles & mossy bank stones along the stream bed
  const pebbleGeo = new THREE.DodecahedronGeometry(0.14, 1);
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, stoneDarkMat, 48);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 48; i++) {
    const z = -3.5 + rng() * 8.1;
    const cx = getStreamCenterX(z);
    const side = (i % 3 === 0) ? (rng() - 0.5) * 0.6 : (rng() > 0.5 ? 1 : -1) * (0.55 + rng() * 0.28);
    dummy.position.set(cx + side, Math.abs(side) > 0.45 ? 0.02 : -0.26, z);
    dummy.scale.set(0.8 + rng() * 1.1, 0.45 + rng() * 0.4, 0.8 + rng() * 1.0);
    dummy.rotation.set(rng(), rng(), rng());
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  root.add(pebbleInst);

  // Animated Bamboo Shishi-odoshi (竹筒水器 — fills, tips, strikes wet stone, rebounds!)
  const shishiGroup = new THREE.Group();
  shishiGroup.name = 'shishiOdoshi';
  shishiGroup.position.set(getStreamCenterX(-2.1) + 0.52, 0.04, -2.1);
  shishiGroup.rotation.y = -0.35;
  // Twin vertical bamboo supports
  for (const sz of [-0.14, 0.14]) {
    shishiGroup.add(createToonMesh(new THREE.CylinderGeometry(0.032, 0.036, 0.62, 7), bambooMat, { outline: 0.008 }).translateZ(sz).translateY(0.31));
  }
  // Feed bamboo spout
  shishiGroup.add(createToonMesh(new THREE.CylinderGeometry(0.035, 0.038, 0.88, 7), bambooMat, { outline: 0.008 }).translateX(0.38).translateY(0.44));
  const feedPipe = createToonMesh(new THREE.CylinderGeometry(0.024, 0.026, 0.48, 7), bambooMat, { outline: 0.007 });
  feedPipe.rotation.z = Math.PI / 2 + 0.18;
  feedPipe.position.set(0.22, 0.78, 0);
  shishiGroup.add(feedPipe);
  const shishiTrickle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.28, 6), streamFlowMat);
  shishiTrickle.position.set(-0.02, 0.62, 0);
  shishiGroup.add(shishiTrickle);
  // Pivoting seesaw bamboo cylinder
  const shishiPivot = new THREE.Group();
  shishiPivot.position.set(0, 0.42, 0);
  const tippingTube = createToonMesh(new THREE.CylinderGeometry(0.056, 0.056, 0.78, 10), bambooMat, { outline: 0.009 });
  tippingTube.rotation.z = Math.PI / 2;
  shishiPivot.add(tippingTube);
  shishiGroup.add(shishiPivot);
  // Wet striking stone underneath back end
  const strikeRock = createToonMesh(new THREE.DodecahedronGeometry(0.18, 1), stoneDarkMat, { outline: 0.01 });
  strikeRock.scale.set(1.2, 0.7, 1.0);
  strikeRock.position.set(0.34, 0.08, 0);
  shishiGroup.add(strikeRock);
  root.add(shishiGroup);

  // Stone Tsukubai Basin (石手水钵) + Bamboo Ladle beside the stream!
  const tsukuX = getStreamCenterX(-1.35) + 0.95;
  const tsukubai = createToonMesh(new THREE.CylinderGeometry(0.34, 0.28, 0.42, 10), stoneMidMat, { outline: 0.012 });
  tsukubai.position.set(tsukuX, 0.22, -1.35);
  root.add(tsukubai);
  const tsukuWater = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), createToonMaterial({ color: 0x52c8e8, specStrength: 0.7 }));
  tsukuWater.rotation.x = -Math.PI / 2;
  tsukuWater.position.set(tsukuX, 0.44, -1.35);
  root.add(tsukuWater);
  const tLadle = createToonMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 5), bambooDryMat, { castShadow: false });
  tLadle.rotation.z = Math.PI / 2;
  tLadle.rotation.y = 0.4;
  tLadle.position.set(tsukuX, 0.46, -1.35);
  root.add(tLadle);

  // Vermilion Arched Bridge (朱红小拱桥) spanning the stream along the main courtyard path!
  const bridgeX = getStreamCenterX(1.0); // ~0.88
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'vermilionBridge';
  bridgeGroup.position.set(bridgeX, 0.06, 1.0);
  bridgeGroup.rotation.y = -0.18;

  const bSpan = 2.45;
  const bArchH = 0.56;
  const bWidth = 1.15;
  // Curved arched plank deck
  const plankCount = 13;
  for (let i = 0; i < plankCount; i++) {
    const u = i / (plankCount - 1);
    const x = (u - 0.5) * bSpan;
    const y = Math.sin(u * Math.PI) * bArchH;
    const slope = Math.cos(u * Math.PI) * (bArchH * Math.PI / bSpan);
    const plank = createToonMesh(new THREE.BoxGeometry(bSpan / plankCount + 0.02, 0.08, bWidth), woodWarmMat, { outline: 0.008 });
    plank.position.set(x, y, 0);
    plank.rotation.z = Math.atan(slope);
    bridgeGroup.add(plank);
  }
  // Twin curved vermilion handrails + vertical posts with brass giboshi finials!
  const brassMat = createToonMaterial({ color: PALETTE.brassGold, specStrength: 0.78 });
  for (const side of [-bWidth / 2 + 0.05, bWidth / 2 - 0.05]) {
    const railPts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      railPts.push(new THREE.Vector3((u - 0.5) * bSpan, Math.sin(u * Math.PI) * bArchH + 0.58, side));
    }
    const rCurve = new THREE.CatmullRomCurve3(railPts);
    bridgeGroup.add(createToonMesh(new THREE.TubeGeometry(rCurve, 16, 0.045, 7, false), vermMat, { outline: 0.01 }));
    // Mid rail
    const midPts = railPts.map((p) => p.clone().add(new THREE.Vector3(0, -0.26, 0)));
    bridgeGroup.add(createToonMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midPts), 16, 0.028, 6, false), vermMat));
    for (let p = 0; p <= 4; p++) {
      const u = p / 4;
      const px = (u - 0.5) * bSpan;
      const py = Math.sin(u * Math.PI) * bArchH;
      bridgeGroup.add(createToonMesh(new THREE.BoxGeometry(0.085, 0.66, 0.085), vermMat, { outline: 0.009 }).translateX(px).translateY(py + 0.33).translateZ(side));
      if (p === 0 || p === 2 || p === 4) {
        bridgeGroup.add(createToonMesh(new THREE.SphereGeometry(0.068, 8, 7), brassMat, { outline: 0.007 }).translateX(px).translateY(py + 0.68).translateZ(side));
      }
    }
  }
  root.add(bridgeGroup);

  // Downstream Zigzag Wooden Plank Bridge (曲折木板桥 / 八桥) skimming the water before the Pond!
  const yatsuhashi = new THREE.Group();
  yatsuhashi.name = 'zigzagBridge';
  const yPlanks = [
    { pos: [getStreamCenterX(3.35) - 0.55, 0.09, 3.25], rot: 0.32, len: 1.15 },
    { pos: [getStreamCenterX(3.55) + 0.35, 0.09, 3.68], rot: -0.28, len: 1.18 },
  ];
  for (const yp of yPlanks) {
    const p = createToonMesh(new THREE.BoxGeometry(yp.len, 0.075, 0.44), woodMidMat, { outline: 0.009 });
    p.position.set(yp.pos[0], yp.pos[1], yp.pos[2]);
    p.rotation.y = yp.rot;
    yatsuhashi.add(p);
    // Wooden support stakes in stream
    for (const sx of [-0.42, 0.42]) {
      const st = createToonMesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 6), woodDarkMat);
      st.position.set(yp.pos[0] + Math.cos(yp.rot) * sx, -0.08, yp.pos[2] - Math.sin(yp.rot) * sx);
      yatsuhashi.add(st);
    }
  }
  root.add(yatsuhashi);

  // =========================================================================
  // 8.5 KARESANSUI ZEN DRY GARDEN (枯山水) & GARDEN LANTERNS
  // =========================================================================
  const kareGroup = new THREE.Group();
  kareGroup.name = 'karesansui';
  const kareX = -5.1, kareZ = 7.45, kareW = 2.55, kareD = 4.15;
  const sandMesh = createToonMesh(
    new THREE.BoxGeometry(kareW, 0.08, kareD),
    createToonMaterial({ map: textures.karesansui, rimStrength: 0.14, komorebi: 0.45 }),
    { name: 'karesansuiSand', castShadow: false, receiveShadow: true }
  );
  sandMesh.position.set(kareX, 0.06, kareZ);
  kareGroup.add(sandMesh);
  // Crisp dark timber edging around the Zen garden
  const edgeMat = woodDarkMat;
  for (const ez of [-kareD / 2, kareD / 2]) {
    kareGroup.add(createToonMesh(new THREE.BoxGeometry(kareW + 0.14, 0.14, 0.11), edgeMat, { outline: 0.009 }).translateX(kareX).translateY(0.09).translateZ(kareZ + ez));
  }
  for (const ex of [-kareW / 2, kareW / 2]) {
    kareGroup.add(createToonMesh(new THREE.BoxGeometry(0.11, 0.14, kareD + 0.14), edgeMat, { outline: 0.009 }).translateX(kareX + ex).translateY(0.09).translateZ(kareZ));
  }
  // 4 Zen Stones with mossy feet positioned right at the concentric sand ripple centers!
  const zenRocks = [
    [kareX - 0.34, kareZ - 0.65, 0.44, 1.35],
    [kareX - 0.06, kareZ - 0.48, 0.25, 0.92],
    [kareX + 0.44, kareZ + 0.68, 0.38, 1.2],
    [kareX + 0.16, kareZ + 0.92, 0.22, 0.78],
  ];
  for (const [rx, rz, rs, ryScale] of zenRocks) {
    const rock = createToonMesh(new THREE.DodecahedronGeometry(rs, 1), stoneDarkMat, { outline: 0.014 });
    rock.scale.set(1.05, ryScale, 0.88);
    rock.position.set(rx, 0.08 + rs * ryScale * 0.42, rz);
    rock.rotation.y = rng() * Math.PI;
    kareGroup.add(rock);
    const mFoot = createToonMesh(new THREE.CylinderGeometry(rs * 0.95, rs * 1.15, 0.09, 9), mossMat, { castShadow: false });
    mFoot.position.set(rx, 0.11, rz);
    kareGroup.add(mFoot);
  }
  // A few vivid fallen red maple leaves resting delicately on the white sand!
  const sandLeafMat = createToonMaterial({ color: PALETTE.mapleBright, side: THREE.DoubleSide });
  for (const [lx, lz] of [[kareX + 0.55, kareZ - 1.1], [kareX - 0.72, kareZ + 0.42], [kareX + 0.18, kareZ - 0.12], [kareX - 0.35, kareZ + 1.45]]) {
    const lf = createToonMesh(new THREE.CircleGeometry(0.09, 6), sandLeafMat, { castShadow: false });
    lf.rotation.x = -Math.PI / 2;
    lf.position.set(lx, 0.11, lz);
    kareGroup.add(lf);
  }
  // Leaning Bamboo Sand Rake (竹耙) beside the Karesansui border!
  const rake = new THREE.Group();
  rake.position.set(kareX - kareW / 2 - 0.12, 0.08, kareZ - 1.55);
  rake.rotation.set(0.28, 0.22, -0.32);
  rake.add(createToonMesh(new THREE.CylinderGeometry(0.02, 0.022, 1.45, 6), bambooDryMat, { outline: 0.007 }).translateY(0.72));
  rake.add(createToonMesh(new THREE.BoxGeometry(0.46, 0.05, 0.05), woodWarmMat, { outline: 0.007 }).translateY(0.06));
  for (let t = -0.18; t <= 0.181; t += 0.09) {
    rake.add(createToonMesh(new THREE.BoxGeometry(0.02, 0.12, 0.03), woodWarmMat).translateX(t).translateY(0.0));
  }
  kareGroup.add(rake);
  root.add(kareGroup);

  // Additional mossy Stone Lanterns at path bends
  const addGardenLantern = (x, z, scale = 0.85) => {
    const y = getCourtyardHeight(x, z);
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    lg.scale.setScalar(scale);
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 6), stoneMidMat, { outline: 0.011 }).translateY(0.08));
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.65, 8), stoneLightMat, { outline: 0.011 }).translateY(0.48));
    lg.add(createToonMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 6), createToonMaterial({ color: 0xfff3d4, emissive: 0xffc668, emissiveIntensity: 0.4 }), { outline: 0.008 }).translateY(0.95));
    lg.add(createToonMesh(new THREE.ConeGeometry(0.36, 0.24, 6), stoneMidMat, { outline: 0.012 }).translateY(1.2));
    root.add(lg);
  };
  addGardenLantern(-7.05, 4.75, 0.82);
  addGardenLantern(2.85, 0.65, 0.85);

  // =========================================================================
  // 8.6 RED-FELT BENCH, VERMILION PARASOL, DANGO, LEAF PILE & SWEET POTATOES
  // =========================================================================
  const benchGroup = new THREE.Group();
  benchGroup.name = 'redFeltBench';
  benchGroup.position.set(-1.55, 0.06, -2.55);
  benchGroup.rotation.y = 0.18;
  // Wooden bench + draped vibrant crimson felt cloth (红毡)
  benchGroup.add(createToonMesh(new THREE.BoxGeometry(1.75, 0.08, 0.72), woodMidMat, { outline: 0.012 }).translateY(0.44));
  const feltTop = createToonMesh(new THREE.BoxGeometry(1.78, 0.04, 0.76), redFeltMat, { outline: 0.01 });
  feltTop.position.y = 0.49;
  benchGroup.add(feltTop);
  const feltDrape = createToonMesh(new THREE.BoxGeometry(1.78, 0.32, 0.04), redFeltMat, { outline: 0.009 });
  feltDrape.position.set(0, 0.34, 0.37);
  benchGroup.add(feltDrape);
  for (const lx of [-0.72, 0.72]) {
    benchGroup.add(createToonMesh(new THREE.BoxGeometry(0.09, 0.44, 0.62), woodDarkMat, { outline: 0.009 }).translateX(lx).translateY(0.22));
  }
  // Plate of tri-color Dango skewers & 2 Ceramic Teacups on the Red-Felt Bench!
  const dPlate = createToonMesh(new THREE.BoxGeometry(0.34, 0.025, 0.22), woodDarkMat, { outline: 0.006 });
  dPlate.position.set(0.24, 0.525, 0.04);
  benchGroup.add(dPlate);
  const dangoCols = [0xf2a8b8, 0xfaf5eb, 0x89ba68];
  for (let sk = 0; sk < 2; sk++) {
    for (let d = 0; d < 3; d++) {
      const ball = createToonMesh(new THREE.SphereGeometry(0.036, 7, 6), createToonMaterial({ color: dangoCols[d] }), { castShadow: false });
      ball.position.set(0.16 + d * 0.07, 0.56, -0.02 + sk * 0.09);
      benchGroup.add(ball);
    }
  }
  for (const [cx, cz] of [[-0.22, 0.08], [-0.42, -0.06]]) {
    const cup = createToonMesh(new THREE.CylinderGeometry(0.045, 0.036, 0.085, 8), createToonMaterial({ color: 0xf4eee0 }), { outline: 0.006 });
    cup.position.set(cx, 0.555, cz);
    benchGroup.add(cup);
  }
  // Tall Open Vermilion Japanese Parasol (朱红大伞 / 野点伞) shading the bench!
  const parasol = new THREE.Group();
  parasol.position.set(-0.98, 0, -0.25);
  parasol.rotation.z = -0.08;
  parasol.add(createToonMesh(new THREE.CylinderGeometry(0.042, 0.048, 2.55, 8), woodDarkMat, { outline: 0.01 }).translateY(1.275));
  const pCanopy = createToonMesh(
    new THREE.ConeGeometry(1.52, 0.56, 20),
    createToonMaterial({ color: PALETTE.redFelt, translucency: 0.35, rimStrength: 0.3, side: THREE.DoubleSide }),
    { name: 'vermilionParasol', outline: 0.016 }
  );
  pCanopy.position.y = 2.46;
  parasol.add(pCanopy);
  // White decorative circle band near parasol top
  const pRing = createToonMesh(new THREE.ConeGeometry(0.54, 0.21, 20), createToonMaterial({ color: 0xfdf5e6 }), { castShadow: false });
  pRing.position.y = 2.65;
  parasol.add(pRing);
  benchGroup.add(parasol);
  root.add(benchGroup);

  // Fallen Leaf Pile with Roasting Sweet Potatoes (煨红薯) & Bamboo Broom (竹扫帚)!
  const leafPilePos = new THREE.Vector3(-0.35, 0.06, -1.18);
  const pileGroup = new THREE.Group();
  pileGroup.name = 'leafPile';
  pileGroup.position.copy(leafPilePos);
  const pileColors = [PALETTE.mapleMid, PALETTE.ginkgoGold, PALETTE.mapleDeep, 0xb8662c];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rad = i < 4 ? 0.14 : 0.32;
    const m = createToonMesh(
      new THREE.DodecahedronGeometry(0.18 + rng() * 0.08, 0),
      createToonMaterial({ color: pileColors[i % pileColors.length], rimStrength: 0.2 }),
      { outline: 0.008 }
    );
    m.scale.set(1.25, 0.55, 1.15);
    m.position.set(Math.cos(a) * rad, 0.08 + (i < 4 ? 0.12 : 0), Math.sin(a) * rad);
    pileGroup.add(m);
  }
  // Two roasting purple-skinned sweet potatoes nestled in warm embers!
  const potatoMat = createToonMaterial({ color: 0x7b2d44, rimStrength: 0.24 });
  for (const [px, pz, rot] of [[-0.08, 0.22, 0.5], [0.14, 0.16, -0.4]]) {
    const sp = createToonMesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), potatoMat, { outline: 0.007 });
    sp.rotation.set(Math.PI / 2, 0, rot);
    sp.position.set(px, 0.13, pz);
    pileGroup.add(sp);
  }
  const emberGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), new THREE.MeshBasicMaterial({ color: 0xff6b24 }));
  emberGlow.scale.set(1.3, 0.4, 1.3);
  emberGlow.position.set(0.02, 0.1, 0.05);
  pileGroup.add(emberGlow);

  // Bamboo Broom (竹扫帚) leaning near the leaf pile!
  const broom = new THREE.Group();
  broom.position.set(-0.62, 0, -0.35);
  broom.rotation.set(0.32, 0.4, 0.45);
  broom.add(createToonMesh(new THREE.CylinderGeometry(0.02, 0.024, 1.55, 6), bambooDryMat, { outline: 0.007 }).translateY(0.775));
  const bristles = createToonMesh(new THREE.ConeGeometry(0.18, 0.44, 9), createToonMaterial({ color: 0x8f7146 }), { outline: 0.008 });
  bristles.position.y = 0.22;
  broom.add(bristles);
  pileGroup.add(broom);
  root.add(pileGroup);

  // =========================================================================
  // 8.7 PINWHEEL WOODEN RACK (风车架) & ROW OF 4 JIZO STONE STATUES (小石像)
  // =========================================================================
  const pinwheelRack = new THREE.Group();
  pinwheelRack.name = 'pinwheelRack';
  pinwheelRack.position.set(4.55, 0.04, 5.55);
  pinwheelRack.rotation.y = 0.55;
  for (const sx of [-0.95, 0.95]) {
    pinwheelRack.add(createToonMesh(new THREE.BoxGeometry(0.08, 1.65, 0.08), woodMidMat, { outline: 0.009 }).translateX(sx).translateY(0.825));
  }
  const pwRoof = createToonMesh(new THREE.BoxGeometry(2.15, 0.09, 0.42), woodDarkMat, { outline: 0.01 });
  pwRoof.position.y = 1.68;
  pinwheelRack.add(pwRoof);

  const pinwheels = [];
  const pwColors = [0xd9352b, 0xf27d26, 0xf6ce38, 0xfaf5eb];
  for (let row = 0; row < 3; row++) {
    const ry = 0.58 + row * 0.42;
    pinwheelRack.add(createToonMesh(new THREE.BoxGeometry(1.92, 0.055, 0.055), woodWarmMat).translateY(ry));
    for (let col = 0; col < 6; col++) {
      const px = -0.76 + col * 0.304;
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(px, ry, 0.08);
      const colHex = pwColors[(row + col) % pwColors.length];
      const bladeMat = createToonMaterial({ color: colHex, side: THREE.DoubleSide, translucency: 0.3 });
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2;
        const blade = createToonMesh(new THREE.ConeGeometry(0.075, 0.13, 3), bladeMat, { castShadow: false });
        blade.position.set(Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0);
        blade.rotation.z = a - Math.PI / 2 + 0.35;
        wheelPivot.add(blade);
      }
      wheelPivot.add(createToonMesh(new THREE.SphereGeometry(0.022, 6, 5), createToonMaterial({ color: 0xffd75e }), { castShadow: false }));
      pinwheelRack.add(wheelPivot);
      pinwheels.push({
        pivot: wheelPivot,
        order: col + row * 0.35, // For sequential gust wave across the rack!
        basePhase: rng() * Math.PI * 2,
      });
    }
  }
  root.add(pinwheelRack);

  // Row of 4 Cute Jizo Stone Statues (小石像) with Red Bibs, Knit Hats, Coins, Mandarins & Mini Pinwheels!
  const jizoGroup = new THREE.Group();
  jizoGroup.name = 'jizoStatues';
  const hatColors = [0xc92c2c, 0xd98a2b, 0xc92c2c, 0xb83832];
  for (let i = 0; i < 4; i++) {
    const jx = 4.92 + i * 0.08;
    const jz = 7.25 + i * 0.56;
    const jg = new THREE.Group();
    jg.position.set(jx, 0.04, jz);
    jg.rotation.y = 1.42;
    jg.add(createToonMesh(new THREE.BoxGeometry(0.36, 0.14, 0.34), stoneMidMat, { outline: 0.009 }).translateY(0.07));
    jg.add(createToonMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 9), stoneLightMat, { outline: 0.009 }).translateY(0.32));
    jg.add(createToonMesh(new THREE.SphereGeometry(0.125, 10, 9), stoneLightMat, { outline: 0.009 }).translateY(0.58));
    // Red cloth bib (红围兜)
    const bib = createToonMesh(new THREE.ConeGeometry(0.125, 0.16, 7), redFeltMat, { outline: 0.007 });
    bib.rotation.x = Math.PI;
    bib.position.set(0, 0.43, 0.06);
    jg.add(bib);
    // Cozy knitted beanie hat (毛线帽) with pom-pom!
    const hat = createToonMesh(new THREE.SphereGeometry(0.132, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), createToonMaterial({ color: hatColors[i], rimStrength: 0.25 }), { outline: 0.007 });
    hat.position.set(0, 0.61, 0);
    jg.add(hat);
    jg.add(createToonMesh(new THREE.SphereGeometry(0.036, 7, 6), createToonMaterial({ color: hatColors[i] })).translateY(0.75));
    // Offerings at Jizo's feet: Mandarin orange & copper coins!
    if (i % 2 === 0) {
      const mikan = createToonMesh(new THREE.SphereGeometry(0.052, 7, 6), createToonMaterial({ color: 0xf48824 }), { castShadow: false });
      mikan.scale.set(1.05, 0.85, 1.05);
      mikan.position.set(0.1, 0.18, 0.14);
      jg.add(mikan);
    } else {
      const coin = createToonMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 8), createToonMaterial({ color: 0xc28048 }), { castShadow: false });
      coin.position.set(-0.08, 0.15, 0.14);
      jg.add(coin);
    }
    jizoGroup.add(jg);
  }
  root.add(jizoGroup);

  scene.add(root);

  return {
    root,
    shishiPivot,
    shishiTrickle,
    pinwheels,
    smokeAnchor: new THREE.Vector3(leafPilePos.x + 0.02, leafPilePos.y + 0.25, leafPilePos.z + 0.04),
    goldfishJarPos: new THREE.Vector3(jarPos.x, 0.51, jarPos.z),
    shishiPerchPos: new THREE.Vector3(getStreamCenterX(-2.1) + 0.22, 0.58, -2.1),
  };
}
