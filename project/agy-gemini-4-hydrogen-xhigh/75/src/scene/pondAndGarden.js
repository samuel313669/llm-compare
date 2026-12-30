import * as THREE from 'three';
import {
  createToonMaterial,
  getWoodTexture,
  getTartCrustTexture,
  getLimeSliceTexture,
  getStarfruitSliceTexture,
  getNotebookTexture,
  SHARED_UNIFORMS,
  markDynamic,
  mergeStaticMeshes,
  mulberry32,
} from './materials.js';
import { POND_CENTER, POND_WATER_RADIUS, POND_CRUST_RADIUS, FRONT_CUT_Z } from './baseAndTerrain.js';

export function buildPondAndGarden(scene) {
  const group = new THREE.Group();
  group.name = 'PondAndGarden';
  const rng = mulberry32(5505);

  const woodMat = createToonMaterial({
    map: getWoodTexture('#6f492e', '#4c2e1c', 5),
    color: 0xffffff,
    rimStrength: 0.25,
  });
  const bambooMat = createToonMaterial({ color: 0x89a65a, rimStrength: 0.25 });
  const weatheredBambooMat = createToonMaterial({ color: 0xa8925a, rimStrength: 0.22 });
  const stoneMat = createToonMaterial({ color: 0x8b888c, rimStrength: 0.24 });
  const darkStoneMat = createToonMaterial({ color: 0x5d5a62, rimStrength: 0.22 });
  const vermilionMat = createToonMaterial({ color: 0xd94734, rimStrength: 0.36 });
  const redFeltMat = createToonMaterial({ color: 0xc92c2c, rimStrength: 0.28 });
  const brassMat = createToonMaterial({ color: 0xe5bc5e, rimStrength: 0.55 });

  // =========================================================================
  // 1. DESSERT TART POND (甜点水池) WITH FRONT CUTAWAY & CAKE SERVER SLICE
  // =========================================================================
  const pondGroup = new THREE.Group();
  const dz = FRONT_CUT_Z - POND_CENTER.y; // 2.6
  const halfW = Math.sqrt(POND_WATER_RADIUS * POND_WATER_RADIUS - dz * dz); // ~2.416
  const halfC = Math.sqrt(POND_CRUST_RADIUS * POND_CRUST_RADIUS - dz * dz); // ~3.105

  // Angle around POND_CENTER in XZ: x = cx + r*cos(a), z = cz + r*sin(a)
  // Front cut z=12 hits at a_right = +asin(dz/R) ~ +0.822, a_left = PI - 0.822 ~ 2.319 (or -3.964)
  const aRight = Math.atan2(dz, POND_WATER_RADIUS > 0 ? halfW : 1); // ~ +0.822
  const aLeft = Math.PI - aRight - Math.PI * 2; // ~ -3.964
  // Wedge cutout on front-right bank: centered at aWedge = 0.08, width = 0.34
  const wedgeA0 = -0.10;
  const wedgeA1 = 0.26;

  const crustMat = createToonMaterial({
    map: getTartCrustTexture(),
    color: 0xffffff,
    rimStrength: 0.32,
    isCausticReceiver: true,
    side: THREE.DoubleSide,
  });
  const crustInnerMat = createToonMaterial({ color: 0xe5b162, rimStrength: 0.2, side: THREE.DoubleSide });

  // Build tart crust shell in two arcs (skipping the extracted wedge notch!)
  function buildCrustArc(startA, endA, segs) {
    const g = new THREE.Group();
    const span = endA - startA;
    // Outer vertical & rim ring + scalloped pastry flutes
    for (let i = 0; i < segs; i++) {
      const a0 = startA + (span * i) / segs;
      const a1 = startA + (span * (i + 1)) / segs;
      const am = (a0 + a1) * 0.5;
      const arcW = Math.abs(span / segs) * POND_CRUST_RADIUS * 1.15;
      const bx = POND_CENTER.x + Math.cos(am) * ((POND_WATER_RADIUS + POND_CRUST_RADIUS) * 0.5);
      const bz = POND_CENTER.y + Math.sin(am) * ((POND_WATER_RADIUS + POND_CRUST_RADIUS) * 0.5);

      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.56, arcW), crustMat);
      wall.position.set(bx, -0.52, bz);
      wall.rotation.y = -am;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);

      // Smooth overlapping fluted pastry scallops
      const flute = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 6), crustMat);
      flute.scale.set(0.92, 0.45, 1.32);
      flute.position.set(
        POND_CENTER.x + Math.cos(am) * (POND_CRUST_RADIUS - 0.16),
        0.18,
        POND_CENTER.y + Math.sin(am) * (POND_CRUST_RADIUS - 0.16)
      );
      flute.rotation.y = -am;
      flute.castShadow = true;
      g.add(flute);
    }
    return g;
  }
  pondGroup.add(buildCrustArc(aRight, wedgeA1, 7));
  pondGroup.add(buildCrustArc(wedgeA0, aLeft, 48));

  // Inner pond pastry bowl floor (Y = -1.35) clipped at Z = 12 (slightly oversized radius so zero sliver shows)
  const bowlShape = new THREE.Shape();
  bowlShape.moveTo(POND_CENTER.x + halfW + 0.15, -FRONT_CUT_Z);
  bowlShape.absarc(POND_CENTER.x, -POND_CENTER.y, POND_WATER_RADIUS + 0.18, -aRight, -aLeft, false);
  bowlShape.closePath();
  const bowlGeo = new THREE.ShapeGeometry(bowlShape, 40);
  bowlGeo.rotateX(-Math.PI / 2);
  const bowlFloor = new THREE.Mesh(bowlGeo, crustInnerMat);
  bowlFloor.position.y = -1.34;
  bowlFloor.receiveShadow = true;
  pondGroup.add(bowlFloor);

  // Front Cutaway Crust U-Trim framing the water slice at Z = 11.99
  const crustCutShape = new THREE.Shape();
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = POND_CENTER.x - halfC + t * (2 * halfC);
    const n = (x - POND_CENTER.x) / halfC;
    const yOut = -1.68 * Math.pow(Math.sqrt(Math.max(0, 1 - n * n)), 0.42);
    if (i === 0) crustCutShape.moveTo(x, 0.25);
    crustCutShape.lineTo(x, yOut);
  }
  crustCutShape.lineTo(POND_CENTER.x + halfC, 0.25);
  const innerHalf = halfW - 0.04;
  crustCutShape.lineTo(POND_CENTER.x + innerHalf, 0.25);
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = POND_CENTER.x - innerHalf + t * (2 * innerHalf);
    const n = (x - POND_CENTER.x) / innerHalf;
    const yIn = -1.35 * Math.pow(Math.sqrt(Math.max(0, 1 - n * n)), 0.35);
    crustCutShape.lineTo(x, yIn);
  }
  crustCutShape.lineTo(POND_CENTER.x - innerHalf, 0.25);
  crustCutShape.closePath();
  const crustCutMesh = new THREE.Mesh(new THREE.ShapeGeometry(crustCutShape), crustMat);
  crustCutMesh.position.z = FRONT_CUT_Z - 0.01;
  pondGroup.add(crustCutMesh);

  // Scattered pastry crumbs on mossy bank around tart
  for (let c = 0; c < 18; c++) {
    const a = -0.3 - rng() * 3.2;
    const r = POND_CRUST_RADIUS + 0.15 + rng() * 0.45;
    const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055 + rng() * 0.04, 0), crustMat);
    cr.position.set(POND_CENTER.x + Math.cos(a) * r, 0.04, POND_CENTER.y + Math.sin(a) * r);
    cr.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    pondGroup.add(cr);
  }

  // Extracted Tart Slice on Silver Cake Server (acting as a small bridge!)
  const sliceMidA = (wedgeA0 + wedgeA1) * 0.5;
  const sliceGroup = new THREE.Group();
  sliceGroup.position.set(
    POND_CENTER.x + Math.cos(sliceMidA) * (POND_CRUST_RADIUS + 0.35),
    0.02,
    POND_CENTER.y + Math.sin(sliceMidA) * (POND_CRUST_RADIUS + 0.35)
  );
  sliceGroup.rotation.y = -sliceMidA + Math.PI / 2;

  const silverMat = createToonMaterial({ color: 0xe3eaef, rimStrength: 0.7, rimColor: 0xffffff });
  const serverBlade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.35, 3), silverMat);
  serverBlade.scale.set(1.0, 1.0, 0.04);
  serverBlade.rotation.x = Math.PI / 2;
  serverBlade.position.set(0, 0.08, -0.35);
  const serverHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 1.15), silverMat);
  serverHandle.position.set(0, 0.14, 0.75);
  serverHandle.rotation.x = -0.14;
  sliceGroup.add(serverBlade, serverHandle);

  // Actual tart slice sitting atop server blade
  const wedgePastry = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.78, 0.45, 3, 1, false, 0, Math.PI * 0.38),
    crustMat
  );
  wedgePastry.rotation.y = -Math.PI * 0.19;
  wedgePastry.position.set(0, 0.32, -0.38);
  const wedgeJelly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.76, 0.22, 3, 1, false, 0, Math.PI * 0.38),
    createToonMaterial({ color: 0x5cc4ea, transparent: true, opacity: 0.85, rimStrength: 0.45 })
  );
  wedgeJelly.rotation.y = -Math.PI * 0.19;
  wedgeJelly.position.set(0, 0.56, -0.38);
  sliceGroup.add(wedgePastry, wedgeJelly);
  pondGroup.add(sliceGroup);

  // Pond Translucent Jelly Water Surface (custom cel-water ShaderMaterial)
  const waterUniforms = {
    uTime: SHARED_UNIFORMS.uTime,
    uCloudStrength: SHARED_UNIFORMS.uCloudStrength,
    uGustStrength: SHARED_UNIFORMS.uGustStrength,
  };
  const waterSurfaceMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGustStrength;
      varying vec2 vWorldXZ;
      varying vec2 vLocalPos;
      void main() {
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        float ripple = sin(wp.x * 2.2 + uTime * 2.1) * cos(wp.z * 2.5 - uTime * 1.7);
        wp.y += ripple * (0.015 + uGustStrength * 0.025);
        vWorldXZ = wp.xz;
        vLocalPos = position.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCloudStrength;
      uniform float uGustStrength;
      varying vec2 vWorldXZ;
      varying vec2 vLocalPos;
      void main() {
        float w1 = sin(vWorldXZ.x * 3.1 + uTime * 1.7 + cos(vWorldXZ.y * 2.4 - uTime * 1.1));
        float w2 = cos(vWorldXZ.y * 3.6 - uTime * 1.4 + sin(vWorldXZ.x * 2.8 + uTime * 1.5));
        float sum = (w1 + w2) * 0.5;
        // Stylized cel reflection blocks (色块化波光)
        vec3 baseWater = vec3(0.26, 0.72, 0.90);
        vec3 deepWater = vec3(0.16, 0.55, 0.78);
        vec3 highlightCol = vec3(0.76, 0.96, 1.0);
        vec3 col = mix(deepWater, baseWater, step(-0.15, sum));
        float glints = step(0.68 - uGustStrength * 0.12, sum) * (1.0 - uCloudStrength * 0.65);
        col = mix(col, highlightCol, glints * 0.72);
        // Periodic leaf-drop ripple rings
        float rDist = length(vWorldXZ - vec2(-0.8, 8.3));
        float ringT = fract(uTime * 0.25);
        float rippleRing = smoothstep(0.06, 0.0, abs(rDist - ringT * 1.8)) * (1.0 - ringT);
        col = mix(col, vec3(0.95, 0.99, 1.0), rippleRing * 0.75);
        gl_FragColor = vec4(col, 0.62);
      }
    `,
  });

  // Water surface clipped at Z = 11.98
  const waterShape = new THREE.Shape();
  waterShape.moveTo(POND_CENTER.x + halfW, -FRONT_CUT_Z + 0.02);
  waterShape.absarc(POND_CENTER.x, -POND_CENTER.y, POND_WATER_RADIUS, -aRight, -aLeft, false);
  waterShape.closePath();
  const waterGeo = new THREE.ShapeGeometry(waterShape, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterSurface = new THREE.Mesh(waterGeo, waterSurfaceMat);
  waterSurface.position.y = -0.05;
  pondGroup.add(waterSurface);

  // Front Cutaway Translucent Jelly Water Pane (at Z = 11.98, revealing underwater fruit & koi!)
  const cutWaterShape = new THREE.Shape();
  cutWaterShape.moveTo(POND_CENTER.x - halfW, -0.05);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = POND_CENTER.x - halfW + t * (2 * halfW);
    const n = (x - POND_CENTER.x) / halfW;
    const yIn = -1.34 * Math.pow(Math.sqrt(Math.max(0, 1 - n * n)), 0.35);
    cutWaterShape.lineTo(x, yIn);
  }
  cutWaterShape.lineTo(POND_CENTER.x + halfW, -0.05);
  cutWaterShape.closePath();
  const cutWaterMat = new THREE.MeshBasicMaterial({
    color: 0x58c4eb,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cutWaterPane = new THREE.Mesh(new THREE.ShapeGeometry(cutWaterShape), cutWaterMat);
  cutWaterPane.position.z = FRONT_CUT_Z - 0.02;
  pondGroup.add(cutWaterPane);

  // Floating & Suspended Fruits (Lime slices, Starfruit slices, Mint leaves, Blueberries)
  const limeMat = createToonMaterial({ map: getLimeSliceTexture(), color: 0xffffff, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
  const starMat = createToonMaterial({ map: getStarfruitSliceTexture(), color: 0xffffff, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
  const blueberryMat = createToonMaterial({ color: 0x2f3b7d, rimStrength: 0.45 });
  const mintMat = createToonMaterial({ color: 0x4ca452, rimStrength: 0.35 });

  const floatingFruits = [];
  // Lime stepping stones across pond (connecting left path (-3.8, 6.6) -> right path (+3.2, 6.8))
  const limeSteppingCoords = [
    [-2.5, 6.95, 0.56], [-1.35, 7.0, 0.54], [-0.15, 7.1, 0.58], [1.05, 7.05, 0.55], [2.2, 6.95, 0.54],
  ];
  for (const [lx, lz, lr] of limeSteppingCoords) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.06, 16), limeMat);
    disc.position.set(lx, -0.04, lz);
    disc.receiveShadow = true;
    pondGroup.add(disc);
    floatingFruits.push({ obj: disc, baseY: -0.04, phase: lx * 1.4 });
  }

  // Extra decorative floating lime & starfruit slices (including basking turtle slice at (-1.4, 9.5)!)
  const extraSurfaceSlices = [
    { type: 'lime', x: -1.45, z: 9.5, r: 0.62 },
    { type: 'lime', x: 1.55, z: 8.6, r: 0.48 },
    { type: 'star', x: -0.45, z: 8.4, r: 0.36 },
    { type: 'star', x: 0.75, z: 10.2, r: 0.34 },
    { type: 'star', x: -2.05, z: 8.1, r: 0.30 },
  ];
  for (const fs of extraSurfaceSlices) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(fs.r, fs.r, 0.05, fs.type === 'lime' ? 16 : 10),
      fs.type === 'lime' ? limeMat : starMat
    );
    m.position.set(fs.x, -0.035, fs.z);
    pondGroup.add(m);
    floatingFruits.push({ obj: m, baseY: -0.035, phase: fs.x * 2.1 + fs.z });
  }

  // Suspended underwater fruit slices & blueberries visible in front cutaway (Z in [10.6..11.8])!
  const underwaterFruits = [
    { type: 'lime', x: -1.35, y: -0.52, z: 11.45, r: 0.38, rx: 0.4, rz: 0.25 },
    { type: 'star', x: -0.35, y: -0.82, z: 11.55, r: 0.28, rx: -0.3, rz: 0.5 },
    { type: 'lime', x: 0.95, y: -0.48, z: 11.35, r: 0.34, rx: 0.25, rz: -0.4 },
    { type: 'star', x: 1.45, y: -0.92, z: 11.50, r: 0.24, rx: 0.5, rz: 0.2 },
    { type: 'lime', x: 0.15, y: -1.05, z: 11.1, r: 0.36, rx: 0.18, rz: -0.2 },
  ];
  for (const uf of underwaterFruits) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(uf.r, uf.r, 0.05, 14),
      uf.type === 'lime' ? limeMat : starMat
    );
    m.position.set(uf.x, uf.y, uf.z);
    m.rotation.set(uf.rx, 0.4, uf.rz);
    pondGroup.add(m);
    floatingFruits.push({ obj: m, baseY: uf.y, phase: uf.x * 3.0, amp: 0.025 });
  }

  // Blueberries & Mint Leaves
  for (let b = 0; b < 16; b++) {
    const bx = POND_CENTER.x + (rng() - 0.5) * 4.2;
    const bz = 7.4 + rng() * 4.2;
    const by = b < 6 ? -0.35 - rng() * 0.72 : -0.02;
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), blueberryMat);
    bb.position.set(bx, by, bz);
    pondGroup.add(bb);
  }
  for (let m = 0; m < 10; m++) {
    const mx = POND_CENTER.x + (rng() - 0.5) * 4.4;
    const mz = 7.2 + rng() * 4.0;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), mintMat);
    leaf.scale.set(1.5, 0.2, 0.8);
    leaf.position.set(mx, -0.02, mz);
    leaf.rotation.y = rng() * Math.PI;
    pondGroup.add(leaf);
  }

  // Pondside Props: Low Stone Lantern, Boulders, Pampas Grass, Folding Stool + Sketchbook + Pencils
  const lowLantern = new THREE.Group();
  lowLantern.position.set(-3.95, 0, 5.15);
  const llLegs = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.28, 6), stoneMat);
  llLegs.position.y = 0.14;
  const llFire = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.20, 0.22),
    createToonMaterial({ color: 0xfff0d0, emissive: 0xffac4d, emissiveIntensity: 0.55 })
  );
  llFire.position.y = 0.38;
  const llHat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.18, 6), stoneMat);
  llHat.position.y = 0.56;
  lowLantern.add(llLegs, llFire, llHat);
  pondGroup.add(lowLantern);

  // Pond rim rocks
  for (const [rx, rz, rr] of [[-4.2, 6.2, 0.38], [3.5, 5.9, 0.44], [3.9, 7.6, 0.32]]) {
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 1), darkStoneMat);
    rk.scale.set(1.2, 0.72, 1.0);
    rk.position.set(rx, rr * 0.3, rz);
    rk.castShadow = true;
    pondGroup.add(rk);
  }

  // Pampas Grass (芒草) with feathery backlit plumes swaying in wind gusts
  const pampasStalkMat = createToonMaterial({ color: 0x8e9d59, isFoliage: true, swayAmp: 0.06 });
  const pampasPlumeMat = createToonMaterial({
    color: 0xf6eed8,
    rimStrength: 0.75,
    rimColor: 0xffe4a8,
    isFoliage: true,
    swayAmp: 0.08,
  });
  const pampasClumps = [];
  for (const [px, pz] of [[3.6, 6.2], [3.8, 7.1], [-4.25, 7.7]]) {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    for (let k = 0; k < 7; k++) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1.15 + rng() * 0.35, 5), pampasStalkMat);
      const ang = (k / 7) * Math.PI * 2;
      stalk.position.set(Math.cos(ang) * 0.14, 0.58, Math.sin(ang) * 0.14);
      stalk.rotation.set(Math.sin(ang) * 0.22, 0, -Math.cos(ang) * 0.22);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.36, 6), pampasPlumeMat);
      plume.position.set(Math.cos(ang) * 0.24, 1.18, Math.sin(ang) * 0.24);
      plume.rotation.copy(stalk.rotation);
      pg.add(stalk, plume);
    }
    pondGroup.add(pg);
    pampasClumps.push({ obj: pg, x: px, z: pz });
  }

  // Folding Stool + Open Sketchbook + Pencils at left-front bank (-4.4, 0, 10.6)
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(-4.4, 0, 10.55);
  stoolGroup.rotation.y = 0.5;
  for (const sz of [-0.14, 0.14]) {
    for (const d of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.52, 0.035), woodMat);
      leg.position.set(0, 0.24, sz);
      leg.rotation.z = d * 0.42;
      stoolGroup.add(leg);
    }
  }
  const stoolSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.04, 0.34),
    createToonMaterial({ color: 0xcbb692 })
  );
  stoolSeat.position.y = 0.46;
  const pondSketch = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.025, 0.22),
    createToonMaterial({ map: getNotebookTexture(), color: 0xffffff })
  );
  pondSketch.position.set(0, 0.495, 0);
  pondSketch.rotation.y = 0.2;
  const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 5), vermilionMat);
  pencil.rotation.z = Math.PI / 2;
  pencil.position.set(0.14, 0.495, 0.08);
  stoolGroup.add(stoolSeat, pondSketch, pencil);
  pondGroup.add(stoolGroup);

  group.add(pondGroup);

  // =========================================================================
  // 2. WATERFALL, PEBBLE STREAM, SHISHI-ODOSHI, TSUKUBAI & TWO BRIDGES
  // =========================================================================
  const streamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: SHARED_UNIFORMS.uTime },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = fract(vUv.y * 5.0 - uTime * 1.15);
        float streak = smoothstep(0.62, 0.78, sin(vUv.x * 16.0 + sin(flow * 6.28) * 1.5));
        vec3 base = vec3(0.32, 0.76, 0.94);
        vec3 foam = vec3(0.88, 0.98, 1.0);
        vec3 col = mix(base, foam, streak * 0.65);
        gl_FragColor = vec4(col, 0.78);
      }
    `,
  });

  // Slender Waterfall spilling from Chozuya terrace edge (1.4, 3.25 -> 0.0, -3.95)
  const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 3.32), streamMat);
  waterfall.position.set(1.42, 1.62, -3.88);
  waterfall.rotation.x = -0.05;
  group.add(waterfall);

  // Stream Ribbon winding from waterfall base (1.4, -3.8) -> pond mouth (-0.3, 6.0)
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.42, 0.04, -3.8),
    new THREE.Vector3(1.05, 0.04, -1.9),
    new THREE.Vector3(0.25, 0.04, -0.2),
    new THREE.Vector3(-0.05, 0.04, 1.4),
    new THREE.Vector3(-0.22, 0.04, 3.8),
    new THREE.Vector3(-0.3, 0.04, 6.05),
  ]);
  const streamPts = streamCurve.getPoints(36);
  const sVerts = [];
  const sUvs = [];
  const sIdx = [];
  for (let i = 0; i < streamPts.length; i++) {
    const p = streamPts[i];
    const tangent = streamCurve.getTangent(i / (streamPts.length - 1));
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(0.55);
    sVerts.push(p.x - side.x, p.y, p.z - side.z);
    sVerts.push(p.x + side.x, p.y, p.z + side.z);
    sUvs.push(0, i / (streamPts.length - 1));
    sUvs.push(1, i / (streamPts.length - 1));
    if (i < streamPts.length - 1) {
      const base = i * 2;
      sIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(sVerts, 3));
  streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUvs, 2));
  streamGeo.setIndex(sIdx);
  streamGeo.computeVertexNormals();
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  group.add(streamMesh);

  // River pebbles along stream bed & banks
  for (let i = 0; i < 42; i++) {
    const u = rng();
    const p = streamCurve.getPoint(u);
    const sideOff = (rng() - 0.5) * 1.15;
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + rng() * 0.08, 0), stoneMat);
    pebble.scale.set(1.2, 0.5, 1.0);
    pebble.position.set(p.x + sideOff, 0.02, p.z + (rng() - 0.5) * 0.25);
    group.add(pebble);
  }

  // Shishi-odoshi Bamboo Water Clapper (竹筒水器) at (0.72, 0, -1.75)
  const shishiGroup = new THREE.Group();
  shishiGroup.position.set(0.72, 0, -1.75);
  shishiGroup.rotation.y = -0.35;
  for (const sx of [-0.12, 0.12]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.55, 8), bambooMat);
    post.position.set(sx, 0.275, 0);
    shishiGroup.add(post);
  }
  const pivotAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6), bambooMat);
  pivotAxle.rotation.z = Math.PI / 2;
  pivotAxle.position.y = 0.45;
  shishiGroup.add(pivotAxle);

  const shishiClapperPivot = new THREE.Group();
  shishiClapperPivot.position.y = 0.45;
  const clapperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.72, 10), bambooMat);
  clapperTube.rotation.x = Math.PI / 2;
  clapperTube.position.z = 0.06;
  shishiClapperPivot.add(clapperTube);
  shishiGroup.add(shishiClapperPivot);

  const knockStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), darkStoneMat);
  knockStone.scale.set(1.2, 0.7, 1.0);
  knockStone.position.set(0, 0.08, -0.30);
  shishiGroup.add(knockStone);
  group.add(shishiGroup);

  // Tsukubai Stone Water Basin with Bamboo Ladle beside stream (1.65, 0, -2.55)
  const tsuku = new THREE.Group();
  tsuku.position.set(1.65, 0, -2.55);
  const tBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.36, 10), stoneMat);
  tBasin.position.y = 0.18;
  const tWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 12),
    createToonMaterial({ color: 0x5cc5ec })
  );
  tWater.rotation.x = -Math.PI / 2;
  tWater.position.y = 0.365;
  const tLadle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), bambooMat);
  tLadle.rotation.z = Math.PI / 2;
  tLadle.position.set(0.05, 0.38, 0);
  tsuku.add(tBasin, tWater, tLadle);
  group.add(tsuku);

  // Vermilion Arched Bridge (朱红色小拱桥) at (0.0, 0, 1.35)
  const archBridge = new THREE.Group();
  archBridge.position.set(-0.04, 0.05, 1.35);
  const bridgeSpan = 2.65;
  const deckPlanks = 13;
  for (let i = 0; i < deckPlanks; i++) {
    const u = i / (deckPlanks - 1) - 0.5;
    const x = u * bridgeSpan;
    const y = Math.cos(u * Math.PI) * 0.42 + 0.08;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 1.15), woodMat);
    plank.position.set(x, y, 0);
    plank.rotation.z = -Math.sin(u * Math.PI) * 0.42;
    plank.castShadow = true;
    plank.receiveShadow = true;
    archBridge.add(plank);
  }
  for (const bz of [-0.55, 0.55]) {
    const curvePts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12 - 0.5;
      curvePts.push(new THREE.Vector3(u * bridgeSpan, Math.cos(u * Math.PI) * 0.42 + 0.52, bz));
    }
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 16, 0.045, 7, false),
      vermilionMat
    );
    archBridge.add(rail);
    for (const px of [-bridgeSpan * 0.46, 0, bridgeSpan * 0.46]) {
      const u = px / bridgeSpan;
      const py = Math.cos(u * Math.PI) * 0.42 + 0.08;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.08), vermilionMat);
      post.position.set(px, py + 0.25, bz);
      const giboshi = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat);
      giboshi.position.set(px, py + 0.55, bz);
      archBridge.add(post, giboshi);
    }
  }
  group.add(archBridge);

  // Downstream Zigzag Wooden Plank Bridge (曲折木板桥) at (-0.25, 0.10, 3.85)
  const zigBridge = new THREE.Group();
  const zb1 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.48), woodMat);
  zb1.position.set(-0.45, 0.12, 3.55);
  zb1.rotation.y = 0.28;
  const zb2 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.48), woodMat);
  zb2.position.set(0.28, 0.12, 4.15);
  zb2.rotation.y = -0.32;
  zigBridge.add(zb1, zb2);
  group.add(zigBridge);

  // =========================================================================
  // 3. GARDEN GATE, BAMBOO FENCE, POSTBOX, BICYCLE & STONE WELL (§8.2)
  // =========================================================================
  // Bamboo Fence along front-left (Z = 11.25, X in [-11.6, -4.6], gate gap [-9.4, -8.2])
  function buildFenceSegment(x0, x1, z) {
    const fg = new THREE.Group();
    const len = x1 - x0;
    const midX = (x0 + x1) * 0.5;
    for (const y of [0.35, 0.72]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), weatheredBambooMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(midX, y, z);
      fg.add(rail);
    }
    for (let sx = x0; sx <= x1; sx += 0.18) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.96, 6), bambooMat);
      stick.position.set(sx, 0.48, z);
      stick.castShadow = true;
      fg.add(stick);
    }
    return fg;
  }
  group.add(buildFenceSegment(-11.6, -9.5, 11.25));
  group.add(buildFenceSegment(-8.1, -4.6, 11.25));

  // Roofed Wooden Garden Gate at (-8.8, 0, 11.25)
  const gate = new THREE.Group();
  gate.position.set(-8.8, 0, 11.25);
  for (const gx of [-0.68, 0.68]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.95, 0.14), woodMat);
    post.position.set(gx, 0.975, 0);
    post.castShadow = true;
    gate.add(post);
  }
  const gateRoof = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 0.55, 4),
    createToonMaterial({ color: 0x454b5a, rimStrength: 0.28 })
  );
  gateRoof.rotation.y = Math.PI / 4;
  gateRoof.scale.set(1.35, 0.85, 0.85);
  gateRoof.position.y = 2.15;
  gateRoof.castShadow = true;
  gate.add(gateRoof);
  // Half-open slatted wooden gate doors
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.15, 0.05), woodMat);
    leaf.position.set(side * 0.48, 0.62, -0.32);
    leaf.rotation.y = side * 0.85;
    gate.add(leaf);
  }
  group.add(gate);

  // Red Vintage Postbox beside Gatepost (-9.95, 0, 11.5)
  const postbox = new THREE.Group();
  postbox.position.set(-9.95, 0, 11.5);
  const pbLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 8), darkStoneMat);
  pbLeg.position.y = 0.36;
  const pbBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.58, 12), vermilionMat);
  pbBody.position.y = 0.98;
  pbBody.castShadow = true;
  const pbDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), vermilionMat);
  pbDome.position.y = 1.27;
  postbox.add(pbLeg, pbBody, pbDome);
  group.add(postbox);

  // Leaning Old Bicycle with Wrapped Flower Bouquet in Front Basket (-6.6, 0, 10.65)
  const bike = new THREE.Group();
  bike.position.set(-6.6, 0, 10.65);
  bike.rotation.set(0.14, 0.25, 0);
  const bikeMat = createToonMaterial({ color: 0x3f6563, rimStrength: 0.35 });
  const tireMat = createToonMaterial({ color: 0x2a292f });
  for (const wx of [-0.46, 0.46]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 6, 18), tireMat);
    wheel.position.set(wx, 0.28, 0);
    bike.add(wheel);
  }
  const frameBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 6), bikeMat);
  frameBar.rotation.z = Math.PI / 2 - 0.12;
  frameBar.position.set(0, 0.52, 0);
  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.45, 6), bikeMat);
  seatPost.position.set(-0.20, 0.52, 0);
  const handlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 6), bikeMat);
  handlePost.position.set(0.36, 0.56, 0);
  handlePost.rotation.z = 0.24;
  const bikeBasket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.26), weatheredBambooMat);
  bikeBasket.position.set(0.50, 0.68, 0);
  const wrappedPaper = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.28, 7),
    createToonMaterial({ color: 0xd9b382 })
  );
  wrappedPaper.rotation.x = Math.PI;
  wrappedPaper.position.set(0.50, 0.78, 0);
  const bouquetHead = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.13, 0),
    createToonMaterial({ color: 0xe65c6b })
  );
  bouquetHead.position.set(0.50, 0.90, 0);
  bike.add(frameBar, seatPost, handlePost, bikeBasket, wrappedPaper, bouquetHead);
  group.add(bike);

  // Stone Water Well inside gate (-10.5, 0, 8.7)
  const well = new THREE.Group();
  well.position.set(-10.5, 0, 8.7);
  const wellCurb = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.52, 12), stoneMat);
  wellCurb.position.y = 0.26;
  wellCurb.castShadow = true;
  const wellLid = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.48), woodMat);
  wellLid.position.set(0, 0.54, -0.18);
  for (const px of [-0.46, 0.46]) {
    const wp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), woodMat);
    wp.position.set(px, 0.75, 0);
    well.add(wp);
  }
  const windlass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.96, 8), woodMat);
  windlass.rotation.z = Math.PI / 2;
  windlass.position.set(0, 1.12, 0);
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.42, 4), woodMat);
  wellRoof.rotation.y = Math.PI / 4;
  wellRoof.position.y = 1.48;
  const wBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.22, 10), woodMat);
  wBucket.position.set(0.68, 0.11, 0.25);
  well.add(wellCurb, wellLid, windlass, wellRoof, wBucket);
  group.add(well);

  // =========================================================================
  // 4. BONSAI RACK, CHRYSANTHEMUM DISPLAY & GOLDFISH TUB (§8.3)
  // =========================================================================
  // Stepped Bonsai Rack at (-9.9, 0, -0.1)
  const bonsaiRack = new THREE.Group();
  bonsaiRack.position.set(-9.9, 0, -0.1);
  for (let tier = 0; tier < 3; tier++) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.36), woodMat);
    shelf.position.set(0, 0.24 + tier * 0.24, -0.26 + tier * 0.26);
    shelf.castShadow = true;
    bonsaiRack.add(shelf);
  }
  // Mini bonsai trees & kokedama moss balls on tiers
  const potCerMat = createToonMaterial({ color: 0x3b4d63 });
  const bonsaiSpecs = [
    [-0.45, 0.27, -0.26, 0x528844],
    [0.25, 0.27, -0.26, 0xd94b34],
    [-0.2, 0.51, 0.0, 0x568b48],
    [0.42, 0.51, 0.0, 0xe89238],
    [-0.32, 0.75, 0.26, 0x628c45],
    [0.28, 0.75, 0.26, 0xc84336],
  ];
  for (const [bx, by, bz, col] of bonsaiSpecs) {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    const pot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.18), potCerMat);
    pot.position.y = 0.05;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.18, 6), woodMat);
    trunk.position.y = 0.16;
    trunk.rotation.z = 0.2;
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), createToonMaterial({ color: col }));
    crown.scale.set(1.25, 0.72, 1.0);
    crown.position.set(-0.03, 0.26, 0);
    bg.add(pot, trunk, crown);
    bonsaiRack.add(bg);
  }
  group.add(bonsaiRack);

  // Potted Chrysanthemums Stand (yellow, white, purple blooms) at (-8.5, 0, 0.55)
  const kikuColors = [0xf5cb42, 0xf8f5eb, 0x9c65c9, 0xf2ba38, 0xf4eff4, 0x8b52b8];
  const terraMat = createToonMaterial({ color: 0xb9643d });
  kikuColors.forEach((col, i) => {
    const kx = -9.0 + (i % 3) * 0.45;
    const kz = 0.65 + Math.floor(i / 3) * 0.42;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.22, 10), terraMat);
    pot.position.set(kx, 0.11, kz);
    const leaves = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.14, 8), bambooMat);
    leaves.position.set(kx, 0.26, kz);
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), createToonMaterial({ color: col, rimStrength: 0.4 }));
    bloom.position.set(kx, 0.39, kz);
    group.add(pot, leaves, bloom);
  });

  // Large Ceramic Goldfish Tub (大陶缸) at (-6.0, 0, -0.25)
  const tubGroup = new THREE.Group();
  tubGroup.position.set(-6.0, 0, -0.25);
  const tub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.38, 0.42, 16),
    createToonMaterial({ color: 0x3b6375, rimStrength: 0.35 })
  );
  tub.position.y = 0.21;
  tub.castShadow = true;
  const tubWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.40, 16),
    createToonMaterial({ color: 0x4db8dc, rimStrength: 0.4 })
  );
  tubWater.rotation.x = -Math.PI / 2;
  tubWater.position.y = 0.40;
  tubGroup.add(tub, tubWater);

  // Two Goldfish circling inside ceramic tub!
  const goldfishList = [];
  const gfMat = createToonMaterial({ color: 0xf45f2c, rimStrength: 0.4 });
  for (let g = 0; g < 2; g++) {
    const gf = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 6), gfMat);
    gf.rotation.x = Math.PI / 2;
    tubGroup.add(gf);
    goldfishList.push({ mesh: gf, phase: g * Math.PI, r: 0.18 + g * 0.06 });
  }
  group.add(tubGroup);

  // =========================================================================
  // 5. RED-FELT BENCH, VERMILION PARASOL, BROOM & ROASTING LEAF PILE (§8.6)
  // =========================================================================
  const nook = new THREE.Group();
  nook.position.set(-1.95, 0, -2.15);
  nook.rotation.y = 0.18;

  // Red-felt bench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.36, 0.62), redFeltMat);
  bench.position.y = 0.24;
  bench.castShadow = true;
  bench.receiveShadow = true;
  for (const bx of [-0.68, 0.68]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.52), woodMat);
    leg.position.set(bx, 0.11, 0);
    nook.add(leg);
  }
  nook.add(bench);

  // Plate of 3-color Dango & 2 Teacups on bench
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.28), woodMat);
  tray.position.set(0.25, 0.435, 0);
  nook.add(tray);
  const dangoCols = [0xf49bb2, 0xfaf7ee, 0x7db364];
  dangoCols.forEach((col, i) => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), createToonMaterial({ color: col }));
    ball.position.set(0.16 + i * 0.055, 0.47, -0.02);
    nook.add(ball);
  });
  for (const tx of [0.34, 0.40]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.025, 0.05, 8),
      createToonMaterial({ color: 0xf4ecdc })
    );
    cup.position.set(tx, 0.47, 0.06);
    nook.add(cup);
  }

  // Tall Vermilion Parasol shading bench
  const pPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 8), woodMat);
  pPole.position.set(-0.72, 1.18, -0.45);
  pPole.castShadow = true;
  const pCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.52, 18), vermilionMat);
  pCanopy.position.set(-0.72, 2.38, -0.45);
  pCanopy.castShadow = true;
  nook.add(pPole, pCanopy);
  group.add(nook);

  // Swept Leaf Pile with Bamboo Broom & Roasting Sweet Potatoes + Thin Smoke (-0.35, 0, -2.55)
  const pileGroup = new THREE.Group();
  pileGroup.position.set(-0.35, 0, -2.55);
  const leafPile = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 0.36, 9),
    createToonMaterial({ color: 0xd96332, rimStrength: 0.35 })
  );
  leafPile.position.y = 0.16;
  leafPile.castShadow = true;
  pileGroup.add(leafPile);
  // Sweet potatoes tucked in pile
  const yamMat = createToonMaterial({ color: 0x8a344c });
  for (const yx of [-0.12, 0.10]) {
    const yam = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 8), yamMat);
    yam.rotation.z = Math.PI / 2;
    yam.position.set(yx, 0.24, 0.18);
    pileGroup.add(yam);
  }
  // Leaning bamboo broom
  const broom = new THREE.Group();
  const bStick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.25, 6), bambooMat);
  bStick.position.y = 0.62;
  const bBristles = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 7), weatheredBambooMat);
  bBristles.position.y = 0.18;
  broom.add(bStick, bBristles);
  broom.position.set(0.65, 0, -0.15);
  broom.rotation.z = 0.35;
  pileGroup.add(broom);

  // Thin rising blue-white smoke puffs from leaf pile
  const smokeMat = createToonMaterial({ color: 0xdde8f2, transparent: true, opacity: 0.45, depthWrite: false });
  const smokePuffs = [];
  for (let s = 0; s < 6; s++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 7), smokeMat.clone());
    pileGroup.add(puff);
    smokePuffs.push({ mesh: puff, phase: s / 6 });
  }
  group.add(pileGroup);

  // =========================================================================
  // 6. PINWHEEL RACK & JIZO STONE STATUES AT PATH JUNCTION (5.0, 0, 5.2)
  // =========================================================================
  const pinRack = new THREE.Group();
  pinRack.position.set(4.9, 0, 5.25);
  pinRack.rotation.y = -0.35;
  for (const px of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.06), woodMat);
    post.position.set(px, 0.59, 0);
    pinRack.add(post);
  }
  const pinCols = [0xe84838, 0xf28f34, 0xf5cf42, 0xfbf8f2, 0xeb5a6c];
  const pinwheels = [];
  for (let row = 0; row < 2; row++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.04, 0.05), woodMat);
    bar.position.y = 0.58 + row * 0.42;
    pinRack.add(bar);
    for (let k = 0; k < 5; k++) {
      const wheel = new THREE.Group();
      wheel.position.set(-0.48 + k * 0.24, 0.66 + row * 0.42, 0.06);
      const bladeMat = createToonMaterial({ color: pinCols[(row + k) % 5], side: THREE.DoubleSide });
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 3), bladeMat);
        const a = (b * Math.PI) / 2;
        blade.position.set(Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0);
        blade.rotation.z = a - Math.PI / 2;
        wheel.add(blade);
      }
      pinRack.add(wheel);
      pinwheels.push({ obj: wheel, order: k, phase: (row * 5 + k) * 0.7 });
    }
  }
  group.add(pinRack);

  // Cute Little Stone Statues with Red Bibs, Knitted Hats, Coins & Mandarins (5.2, 0, 4.1)
  const jizoGroup = new THREE.Group();
  jizoGroup.position.set(5.3, 0, 4.0);
  jizoGroup.rotation.y = -0.45;
  const knitRedMat = createToonMaterial({ color: 0xd93832, rimStrength: 0.3 });
  for (let j = 0; j < 4; j++) {
    const jg = new THREE.Group();
    jg.position.set(-0.54 + j * 0.36, 0, (j % 2) * 0.08);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.32, 9), stoneMat);
    body.position.y = 0.16;
    const bib = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.14, 9), knitRedMat);
    bib.rotation.x = Math.PI;
    bib.position.y = 0.25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.10, 9, 9), stoneMat);
    head.position.y = 0.38;
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      knitRedMat
    );
    beanie.position.y = 0.40;
    // Tiny orange mandarin offering at feet
    const offer = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), createToonMaterial({ color: 0xf48b24 }));
    offer.position.set(0.04, 0.032, 0.15);
    jg.add(body, bib, head, beanie, offer);
    jizoGroup.add(jg);
  }
  group.add(jizoGroup);

  floatingFruits.forEach((f) => markDynamic(f.obj));
  markDynamic(waterSurface);
  markDynamic(cutWaterPane);
  markDynamic(waterfall);
  markDynamic(streamMesh);
  markDynamic(shishiClapperPivot);
  goldfishList.forEach((g) => markDynamic(g.mesh));
  smokePuffs.forEach((s) => markDynamic(s.mesh));
  pinwheels.forEach((p) => {
    mergeStaticMeshes(p.obj);
    markDynamic(p.obj);
  });

  mergeStaticMeshes(group);
  scene.add(group);

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION
  // =========================================================================
  function update(t, gustAtFn) {
    // 1. Floating & underwater fruits gentle bob
    for (const ff of floatingFruits) {
      const amp = ff.amp || 0.015;
      ff.obj.position.y = ff.baseY + Math.sin(t * 1.8 + ff.phase) * amp;
    }

    // 2. Shishi-odoshi bamboo clapper 6.0s periodic cycle (fill -> tip -> clack -> return!)
    const cycle = (t % 6.0) / 6.0;
    let angle = -0.22; // resting upright waiting to fill
    if (cycle < 0.72) {
      angle = -0.22 + (cycle / 0.72) * 0.20; // slowly tilting heavier as water fills
    } else if (cycle < 0.80) {
      const u = (cycle - 0.72) / 0.08;
      angle = -0.02 + u * u * 0.62; // tips fast forward dumping water
    } else if (cycle < 0.90) {
      const u = (cycle - 0.80) / 0.10;
      angle = 0.60 - u * 0.88; // snaps back hitting knock stone
    } else {
      const u = (cycle - 0.90) / 0.10;
      angle = -0.28 + Math.sin(u * Math.PI) * 0.08; // damped rebound
    }
    shishiClapperPivot.rotation.x = angle;

    // 3. Goldfish in ceramic tub
    for (const gf of goldfishList) {
      const a = t * 0.9 + gf.phase;
      gf.mesh.position.set(Math.cos(a) * gf.r, 0.36, Math.sin(a) * gf.r);
      gf.mesh.rotation.y = -a;
    }

    // 4. Leaf-pile smoke blown sideways in wind gusts
    const gPile = gustAtFn(-0.35, -2.55);
    for (const sp of smokePuffs) {
      const u = (t * 0.28 + sp.phase) % 1.0;
      sp.mesh.position.set(
        Math.sin(u * 5 + t) * 0.06 - gPile * u * 0.95,
        0.34 + u * 1.45,
        Math.cos(u * 4 + t) * 0.05 - gPile * u * 0.45
      );
      sp.mesh.scale.setScalar(0.65 + u * 1.35);
      sp.mesh.material.opacity = (1.0 - u) * 0.42;
    }

    // 5. Pinwheels spin sequentially across the rack during wind gusts!
    for (const pw of pinwheels) {
      const gPin = gustAtFn(4.9 - pw.order * 0.25, 5.25);
      const baseSpin = Math.max(0, Math.sin(t * 0.6 + pw.phase)) * 1.2;
      const speed = baseSpin + gPin * 11.0;
      // Deterministic integral proxy via smooth continuous angular function
      pw.obj.rotation.z = t * 1.1 + Math.sin(t * 0.7 + pw.phase) * 0.8 + gPin * (t * 8.0 - pw.order * 0.6);
      void speed;
    }
  }

  return { group, update };
}
