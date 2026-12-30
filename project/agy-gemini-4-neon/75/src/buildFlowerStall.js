import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG } from './config.js';
import { createToonMaterial, createToonMesh, mergeLocalGroup } from './toonMaterials.js';

/**
 * Builds the colorful Engawa Flower Stall (Section 6: 檐廊上的花摊):
 * - Rustic wooden drawer table against the front lattice glass doors
 * - Varying-height galvanized tin buckets & wooden flower crates
 * - 7 recognizable cut-flower varieties: Rose, Ranunculus, Anemone, Dahlia, Cosmos, Chrysanthemum, Lavender
 * - Watering can, floral shears, twine spool, kraft wrapping paper roll, scattered petals & clipped stems
 * - Hanging upside-down dried flower bundles under the eave
 * - Handwritten A-frame wooden sign board
 * - Subtle floral reflection tint on the lattice glass window behind
 */
export function buildFlowerStall(scene, textures) {
  const rng = createRNG(60675);
  const root = new THREE.Group();
  root.name = 'flowerStall';

  const FY = DIORAMA.ATELIER_FLOOR_Y + 0.06; // 1.41 top of engawa planks
  const tableX = -5.42;
  const tableZ = -0.68;

  const woodOldMat = createToonMaterial({ color: 0x7c563a, rimStrength: 0.22 });
  const woodCrateMat = createToonMaterial({ color: 0xa67a4e, rimStrength: 0.2 });
  const tinMat = createToonMaterial({
    color: 0xaab5c2,
    specStrength: 0.72,
    specThreshold: 0.84,
    rimStrength: 0.36,
  });
  const stemMat = createToonMaterial({ color: 0x45733b, rimStrength: 0.18 });
  const brassMat = createToonMaterial({ color: PALETTE.brassGold, specStrength: 0.65 });

  // 1. Old Wooden Worktable with Drawers & Brass Knobs
  const tableW = 1.92, tableD = 0.72, tableH = 0.76;
  const tableTop = createToonMesh(new THREE.BoxGeometry(tableW, 0.065, tableD), woodOldMat, { outline: 0.012 });
  tableTop.position.set(tableX, FY + tableH, tableZ);
  root.add(tableTop);

  // Apron & two wooden drawers with brass pulls
  const apron = createToonMesh(new THREE.BoxGeometry(tableW - 0.14, 0.22, tableD - 0.12), woodOldMat, { outline: 0.01 });
  apron.position.set(tableX, FY + tableH - 0.14, tableZ);
  root.add(apron);
  for (const dx of [-0.44, 0.44]) {
    const drawerFace = createToonMesh(new THREE.BoxGeometry(0.76, 0.16, 0.03), woodCrateMat, { outline: 0.008 });
    drawerFace.position.set(tableX + dx, FY + tableH - 0.14, tableZ + tableD / 2 - 0.05);
    root.add(drawerFace);
    const knob = createToonMesh(new THREE.SphereGeometry(0.025, 8, 6), brassMat, { castShadow: false });
    knob.position.set(tableX + dx, FY + tableH - 0.14, tableZ + tableD / 2 - 0.02);
    root.add(knob);
  }
  // 4 table legs + lower shelf
  for (const [lx, lz] of [[-0.86, -0.28], [0.86, -0.28], [-0.86, 0.28], [0.86, 0.28]]) {
    const leg = createToonMesh(new THREE.BoxGeometry(0.075, tableH, 0.075), woodOldMat, { outline: 0.008 });
    leg.position.set(tableX + lx, FY + tableH / 2, tableZ + lz);
    root.add(leg);
  }
  const shelf = createToonMesh(new THREE.BoxGeometry(tableW - 0.16, 0.045, tableD - 0.14), woodOldMat, { castShadow: false });
  shelf.position.set(tableX, FY + 0.18, tableZ);
  root.add(shelf);

  // Wooden flower crates beside & underneath the table
  const cratePositions = [
    [tableX - 0.56, FY + 0.16, tableZ + 0.48, 0.12],
    [tableX + 0.88, FY + 0.16, tableZ + 0.22, -0.18],
    [tableX - 0.45, FY + 0.31, tableZ + 0.04, 0.04],
  ];
  for (const [cx, cy, cz, ry] of cratePositions) {
    const crate = createToonMesh(new THREE.BoxGeometry(0.52, 0.28, 0.36), woodCrateMat, { outline: 0.01 });
    crate.position.set(cx, cy, cz);
    crate.rotation.y = ry;
    root.add(crate);
  }

  // 2. Flower Builders (7 Distinct Botanical Species in Crimson, Orange & Blue-Violet!)
  const swayBouquets = [];
  const makeFlowerHead = (species, colHex) => {
    const fg = new THREE.Group();
    const pMat = createToonMaterial({ color: colHex, translucency: 0.42, rimStrength: 0.28, side: THREE.DoubleSide });

    if (species === 'rose') {
      // Layered cupped crimson/coral rose spiral
      const core = createToonMesh(new THREE.SphereGeometry(0.042, 8, 7), pMat, { castShadow: false });
      fg.add(core);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pet = createToonMesh(new THREE.SphereGeometry(0.036, 7, 6), pMat, { castShadow: false });
        pet.scale.set(0.45, 1.0, 0.9);
        pet.position.set(Math.cos(a) * 0.038, 0.01, Math.sin(a) * 0.038);
        pet.rotation.y = -a;
        fg.add(pet);
      }
    } else if (species === 'ranunculus') {
      // Plump ruffled multi-ring rosette
      for (let r = 0; r < 2; r++) {
        const n = r === 0 ? 5 : 8;
        const rad = r === 0 ? 0.025 : 0.052;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + r * 0.4;
          const pet = createToonMesh(new THREE.SphereGeometry(0.032, 6, 5), pMat, { castShadow: false });
          pet.scale.set(1.0, 0.65, 1.0);
          pet.position.set(Math.cos(a) * rad, r * -0.008, Math.sin(a) * rad);
          fg.add(pet);
        }
      }
    } else if (species === 'anemone') {
      // Wide cupped 6-petal flower with signature jet-black button center!
      const darkCenter = createToonMesh(new THREE.SphereGeometry(0.028, 8, 6), createToonMaterial({ color: 0x1c1824 }), { castShadow: false });
      darkCenter.position.y = 0.015;
      fg.add(darkCenter);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pet = createToonMesh(new THREE.CircleGeometry(0.045, 7), pMat, { castShadow: false });
        pet.rotation.x = -Math.PI / 2 + 0.25;
        pet.rotation.z = a;
        pet.position.set(Math.cos(a) * 0.046, 0.005, Math.sin(a) * 0.046);
        fg.add(pet);
      }
    } else if (species === 'dahlia') {
      // Large fiery starry pompon burst
      const inner = createToonMesh(new THREE.DodecahedronGeometry(0.055, 0), pMat, { castShadow: false });
      fg.add(inner);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const ray = createToonMesh(new THREE.ConeGeometry(0.022, 0.078, 5), pMat, { castShadow: false });
        ray.position.set(Math.cos(a) * 0.055, 0, Math.sin(a) * 0.055);
        ray.rotation.z = -Math.cos(a) * 1.25;
        ray.rotation.x = Math.sin(a) * 1.25;
        fg.add(ray);
      }
    } else if (species === 'cosmos') {
      // Delicate 8-petal daisy with bright yellow button center
      const center = createToonMesh(new THREE.SphereGeometry(0.022, 7, 6), createToonMaterial({ color: 0xf7cf36 }), { castShadow: false });
      fg.add(center);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pet = createToonMesh(new THREE.PlaneGeometry(0.028, 0.068), pMat, { castShadow: false });
        pet.rotation.x = -Math.PI / 2;
        pet.rotation.z = a;
        pet.position.set(Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045);
        fg.add(pet);
      }
    } else if (species === 'chrysanthemum') {
      // Full layered rounded autumn chrysanthemum dome
      const dome = createToonMesh(new THREE.IcosahedronGeometry(0.072, 1), pMat, { castShadow: false });
      dome.scale.set(1.1, 0.72, 1.1);
      fg.add(dome);
    } else if (species === 'lavender') {
      // Slender stacked purple flower spikes
      for (let k = 0; k < 5; k++) {
        const spike = createToonMesh(new THREE.SphereGeometry(0.022 - k * 0.002, 6, 5), pMat, { castShadow: false });
        spike.position.set((k % 2 === 0 ? -0.008 : 0.008), k * 0.036, 0);
        fg.add(spike);
      }
    }
    return fg;
  };

  // Galvanized Tin Buckets packed with distinct cut-flower bunches
  const bucketSpecs = [
    // On top of the worktable
    { pos: [tableX - 0.68, FY + tableH + 0.03, tableZ - 0.14], r: 0.13, h: 0.34, species: 'dahlia', colors: [0xe03b2a, 0xf26e29, 0xd42c54], count: 7 },
    { pos: [tableX - 0.36, FY + tableH + 0.03, tableZ - 0.16], r: 0.12, h: 0.42, species: 'lavender', colors: [0x6f54b8, 0x8a6cd6, 0x5c429e], count: 11 },
    { pos: [tableX - 0.02, FY + tableH + 0.03, tableZ - 0.15], r: 0.13, h: 0.30, species: 'rose', colors: [0xcf2632, 0xe84852, 0xf0785a], count: 8 },
    { pos: [tableX + 0.32, FY + tableH + 0.03, tableZ - 0.14], r: 0.12, h: 0.36, species: 'anemone', colors: [0x4c5cc8, 0x7b56c4, 0xf7f2fa], count: 7 },
    { pos: [tableX + 0.66, FY + tableH + 0.03, tableZ - 0.12], r: 0.13, h: 0.28, species: 'ranunculus', colors: [0xf5842c, 0xf7b03b, 0xe85a32], count: 8 },
    // On the engawa floor / in crates in front & beside table
    { pos: [tableX - 0.62, FY, tableZ + 0.48], r: 0.15, h: 0.40, species: 'cosmos', colors: [0xe84a76, 0xf588a8, 0xd4384e], count: 9 },
    { pos: [tableX + 0.86, FY, tableZ + 0.24], r: 0.15, h: 0.38, species: 'chrysanthemum', colors: [0xf2bc2e, 0xe06d24, 0x9b3e82], count: 7 },
    { pos: [tableX + 0.26, FY + 0.2, tableZ + 0.06], r: 0.12, h: 0.30, species: 'anemone', colors: [0x3d66d4, 0x6748b8], count: 6 },
  ];

  for (let bi = 0; bi < bucketSpecs.length; bi++) {
    const bs = bucketSpecs[bi];
    const bg = new THREE.Group();
    bg.position.set(bs.pos[0], bs.pos[1], bs.pos[2]);

    const bucket = createToonMesh(
      new THREE.CylinderGeometry(bs.r, bs.r * 0.78, bs.h, 12),
      tinMat,
      { outline: 0.01 }
    );
    bucket.position.y = bs.h / 2;
    bg.add(bucket);
    // Bucket rim wire
    const rim = createToonMesh(new THREE.TorusGeometry(bs.r, 0.008, 6, 14), tinMat, { castShadow: false });
    rim.rotation.x = Math.PI / 2;
    rim.position.y = bs.h;
    bg.add(rim);

    // Bouquet group (sways gently in gusts!)
    const bouquet = new THREE.Group();
    bouquet.position.y = bs.h * 0.78;
    for (let k = 0; k < bs.count; k++) {
      const a = (k / bs.count) * Math.PI * 2 + rng() * 0.4;
      const spread = (0.35 + rng() * 0.65) * (bs.r * 0.95);
      const stemH = 0.22 + rng() * 0.24;
      const stem = createToonMesh(new THREE.CylinderGeometry(0.007, 0.008, stemH, 4), stemMat, { castShadow: false });
      stem.position.set(Math.cos(a) * spread * 0.55, stemH * 0.5, Math.sin(a) * spread * 0.55);
      stem.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      bouquet.add(stem);

      const col = bs.colors[k % bs.colors.length];
      const head = makeFlowerHead(bs.species, col);
      head.position.set(Math.cos(a) * spread * 1.15, stemH + 0.02, Math.sin(a) * spread * 1.15);
      head.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
      bouquet.add(head);
    }
    bg.add(bouquet);
    root.add(bg);
    mergeLocalGroup(bouquet);
    swayBouquets.push({ group: bouquet, phase: bi * 0.9 });
  }

  // 3. Florist Tools on Table: Watering Can, Floral Shears, Twine Spool, Kraft Wrapping Paper Roll
  const topY = FY + tableH + 0.035;
  // Galvanized Watering Can (喷壶)
  const canGroup = new THREE.Group();
  canGroup.position.set(tableX - 0.62, topY, tableZ + 0.2);
  canGroup.rotation.y = 0.45;
  const canBody = createToonMesh(new THREE.CylinderGeometry(0.09, 0.1, 0.2, 10), tinMat, { outline: 0.008 });
  canBody.position.y = 0.1;
  canGroup.add(canBody);
  const spout = createToonMesh(new THREE.CylinderGeometry(0.015, 0.025, 0.22, 6), tinMat);
  spout.position.set(0.14, 0.12, 0);
  spout.rotation.z = -0.95;
  canGroup.add(spout);
  const roseHead = createToonMesh(new THREE.ConeGeometry(0.036, 0.045, 8), brassMat);
  roseHead.position.set(0.24, 0.19, 0);
  roseHead.rotation.z = 0.6;
  canGroup.add(roseHead);
  const canHandle = createToonMesh(new THREE.TorusGeometry(0.075, 0.01, 6, 12, Math.PI * 1.3), tinMat);
  canHandle.position.set(-0.08, 0.11, 0);
  canHandle.rotation.z = Math.PI * 0.55;
  canGroup.add(canHandle);
  root.add(canGroup);

  // Floral Shears (花剪)
  const shearsGroup = new THREE.Group();
  shearsGroup.position.set(tableX + 0.05, topY + 0.01, tableZ + 0.2);
  shearsGroup.rotation.y = -0.4;
  for (const ang of [-0.22, 0.22]) {
    const blade = createToonMesh(new THREE.BoxGeometry(0.18, 0.008, 0.02), tinMat, { castShadow: false });
    blade.rotation.y = ang;
    shearsGroup.add(blade);
    const grip = createToonMesh(new THREE.TorusGeometry(0.028, 0.008, 5, 10), createToonMaterial({ color: 0xc93b2d }), { castShadow: false });
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.11, 0, ang * 0.14);
    shearsGroup.add(grip);
  }
  root.add(shearsGroup);

  // Hemp Twine Spool (麻绳) + Kraft Wrapping Paper Roll (牛皮纸)
  const twine = createToonMesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.11, 10),
    createToonMaterial({ color: 0xc8a974 }),
    { outline: 0.007 }
  );
  twine.position.set(tableX + 0.34, topY + 0.055, tableZ + 0.22);
  root.add(twine);

  const kraftPaper = createToonMesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.44, 10),
    createToonMaterial({ color: 0xc99c68 }),
    { outline: 0.008 }
  );
  kraftPaper.rotation.z = Math.PI / 2;
  kraftPaper.rotation.y = 0.22;
  kraftPaper.position.set(tableX + 0.66, topY + 0.048, tableZ + 0.21);
  root.add(kraftPaper);

  // Scattered fallen flower petals & clipped green stems on the engawa floorboards
  const petalColors = [0xe84852, 0xf5842c, 0x7b56c4, 0xf7b03b, 0xe84a76];
  const petalGeo = new THREE.CircleGeometry(0.032, 6);
  petalGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 24; i++) {
    const p = createToonMesh(
      petalGeo,
      createToonMaterial({ color: petalColors[i % petalColors.length], side: THREE.DoubleSide }),
      { castShadow: false }
    );
    p.position.set(tableX + (rng() - 0.5) * 2.1, FY + 0.025, tableZ + 0.42 + rng() * 0.55);
    p.rotation.y = rng() * Math.PI * 2;
    root.add(p);
  }
  for (let i = 0; i < 7; i++) {
    const cs = createToonMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 4), stemMat, { castShadow: false });
    cs.rotation.set(Math.PI / 2, 0, rng() * Math.PI);
    cs.position.set(tableX + (rng() - 0.5) * 1.4, FY + 0.028, tableZ + 0.48 + rng() * 0.45);
    root.add(cs);
  }

  // 4. Upside-Down Hanging Dried Flower Bundles (干花) under the Front Eave above the Stall
  const driedBundles = [];
  const dryColors = [0x9c553b, 0x7f659c, 0xc78f3c, 0xb84c4c];
  for (let i = 0; i < 4; i++) {
    const dg = new THREE.Group();
    dg.position.set(tableX - 0.62 + i * 0.42, DIORAMA.ATELIER_FLOOR_Y + 2.95, tableZ + 0.35);
    const string = createToonMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 4), createToonMaterial({ color: 0xc2ab84 }), { castShadow: false });
    string.position.y = -0.17;
    dg.add(string);
    const dryStems = createToonMesh(new THREE.ConeGeometry(0.075, 0.24, 7), createToonMaterial({ color: 0x8f7950 }), { castShadow: false });
    dryStems.position.y = -0.34;
    dg.add(dryStems);
    const dryBlossoms = createToonMesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      createToonMaterial({ color: dryColors[i], rimStrength: 0.2 }),
      { outline: 0.008 }
    );
    dryBlossoms.scale.set(0.95, 1.25, 0.95);
    dryBlossoms.position.y = -0.49;
    dg.add(dryBlossoms);
    root.add(dg);
    driedBundles.push({ group: dg, phase: i * 1.3 });
  }

  // 5. Handwritten Wooden A-Frame Sign Board (手写小木牌) standing in front of stall
  const signGroup = new THREE.Group();
  signGroup.name = 'flowerStallSign';
  signGroup.position.set(tableX - 1.18, FY + 0.02, tableZ + 0.72);
  signGroup.rotation.y = 0.34;
  const frontBoard = createToonMesh(new THREE.BoxGeometry(0.42, 0.56, 0.03), woodOldMat, { outline: 0.009 });
  frontBoard.position.set(0, 0.28, 0.06);
  frontBoard.rotation.x = -0.18;
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.52),
    createToonMaterial({ map: textures.flowerSign })
  );
  signFace.position.z = 0.018;
  frontBoard.add(signFace);
  signGroup.add(frontBoard);
  const backBoard = createToonMesh(new THREE.BoxGeometry(0.42, 0.56, 0.03), woodOldMat, { outline: 0.008 });
  backBoard.position.set(0, 0.28, -0.06);
  backBoard.rotation.x = 0.18;
  signGroup.add(backBoard);
  root.add(signGroup);

  // 6. Soft Painterly Floral Reflection Plane hovering right on the Lattice Glass behind the Stall!
  const reflMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {},
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        // Stylized soft bokeh color patches mimicking the red, orange & violet bouquets reflected in the glass
        float b1 = smoothstep(0.24, 0.06, length(vUv - vec2(0.18, 0.42)));
        float b2 = smoothstep(0.22, 0.05, length(vUv - vec2(0.38, 0.48)));
        float b3 = smoothstep(0.24, 0.06, length(vUv - vec2(0.58, 0.40)));
        float b4 = smoothstep(0.22, 0.05, length(vUv - vec2(0.78, 0.45)));
        vec3 col = vec3(0.95, 0.35, 0.26) * b1
                 + vec3(0.55, 0.42, 0.88) * b2
                 + vec3(0.92, 0.24, 0.34) * b3
                 + vec3(0.98, 0.62, 0.24) * b4;
        float a = clamp((b1 + b2 + b3 + b4) * 0.22, 0.0, 0.28);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const glassReflection = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.25), reflMat);
  glassReflection.position.set(tableX, FY + 1.15, DIORAMA.ATELIER_MAX_Z + 0.07);
  root.add(glassReflection);

  scene.add(root);

  return {
    root,
    swayBouquets,
    driedBundles,
  };
}
