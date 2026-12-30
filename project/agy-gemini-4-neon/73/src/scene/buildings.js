import * as THREE from 'three';
import { DIORAMA, PALETTE, SHARED_UNIFORMS, createRng } from '../config.js';
import {
  createAnimeMaterial,
  addEdgeOutline,
  addHullOutline,
  createAnimeGlassMaterial,
} from '../materials/animeMaterial.js';

/**
 * Helper to create a detailed plastic fish crate / turnover basket.
 */
export function createFishCrate(colorHex, { withIce = false, withFish = false } = {}) {
  const g = new THREE.Group();
  const mat = createAnimeMaterial({ color: colorHex, wetness: 0.48, rimStrength: 0.22 });
  const w = 0.56;
  const h = 0.24;
  const d = 0.38;
  const wallT = 0.032;

  // Hollow open-top crate so interior ice & fish are genuinely visible!
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), mat);
  bottom.position.y = 0.015;
  bottom.castShadow = true;
  bottom.receiveShadow = true;
  g.add(bottom);

  const sideLongGeom = new THREE.BoxGeometry(w, h, wallT);
  const sideShortGeom = new THREE.BoxGeometry(wallT, h, d - wallT * 2);

  for (const sz of [-d * 0.5 + wallT * 0.5, d * 0.5 - wallT * 0.5]) {
    const s = new THREE.Mesh(sideLongGeom, mat);
    s.position.set(0, h * 0.5, sz);
    s.castShadow = true;
    addEdgeOutline(s, 35, PALETTE.inkSoft, 0.45);
    g.add(s);
  }
  for (const sx of [-w * 0.5 + wallT * 0.5, w * 0.5 - wallT * 0.5]) {
    const s = new THREE.Mesh(sideShortGeom, mat);
    s.position.set(sx, h * 0.5, 0);
    s.castShadow = true;
    addEdgeOutline(s, 35, PALETTE.inkSoft, 0.45);
    g.add(s);
  }
  // Top reinforced lip rim
  const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.03, d + 0.03), mat);
  rim.position.y = h - 0.01;
  g.add(rim);

  if (withIce) {
    const iceMat = createAnimeMaterial({
      color: 0xe2f8fc,
      emissive: 0xb8eef7,
      emissiveIntensity: 0.14,
      wetness: 0.72,
    });
    const iceBed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.11, d - 0.08), iceMat);
    iceBed.position.y = 0.11;
    g.add(iceBed);

    if (withFish) {
      const fishMat = createAnimeMaterial({ color: 0x8db9c9, wetness: 0.75, rimStrength: 0.35 });
      const fishGeom = new THREE.SphereGeometry(0.06, 7, 5);
      fishGeom.scale(2.4, 0.55, 0.75);
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(fishGeom, fishMat);
        f.position.set(-0.08 + i * 0.09, 0.175, (i - 1) * 0.06);
        f.rotation.y = 0.35 + i * 0.25;
        g.add(f);
      }
    }
  }
  return g;
}

/**
 * Builds the Fishermen's Co-op Warehouse (渔协仓库) and Ferry Waiting Room (候船室),
 * both featuring rich, clearly visible interiors, volumetric sunbeams, and animated details.
 */
export function buildHarborBuildings(scene, textures) {
  const rng = createRng(73200);
  const root = new THREE.Group();
  root.name = 'harbor_buildings';
  scene.add(root);

  const QY = DIORAMA.QUAY_Y;

  // =========================================================================
  // 1. FISHERMEN'S CO-OP WAREHOUSE (潮見漁協倉庫)
  // Footprint: X ∈ [-11.3, -5.8], Z ∈ [-3.0, +1.8] (width 5.5, depth 4.8)
  // Open half-raised roller shutter faces +X toward waterfront street!
  // =========================================================================
  const wh = new THREE.Group();
  wh.name = 'coop_warehouse';
  wh.position.set(-8.55, QY, -0.6); // local X ∈ [-2.75, +2.75], Z ∈ [-2.4, +2.4]
  root.add(wh);

  const whW = 5.5;
  const whD = 4.8;
  const whH = 3.25;
  const wallT = 0.16;

  const whExtWallMat = createAnimeMaterial({
    color: 0xd4e2e5,
    map: textures.corrugatedShutter,
    wetness: 0.32,
    rimStrength: 0.2,
  });
  const whIntWallMat = createAnimeMaterial({
    color: 0xe3ecef,
    wetness: 0.15,
    shadowLift: 0.45,
  });
  const whCeilingMat = createAnimeMaterial({
    color: 0xdbe7ea,
    wetness: 0.12,
    caustics: 0.85, // Slowly swaying shimmering water caustics across warehouse ceiling!
    shadowLift: 0.48,
    side: THREE.DoubleSide,
  });
  const whRoofMat = createAnimeMaterial({
    color: 0x5d8494,
    map: textures.corrugatedShutter,
    wetness: 0.52,
    rimStrength: 0.28,
  });
  const whFloorMat = createAnimeMaterial({
    color: 0x9fb5bd,
    map: textures.concreteDeck,
    wetness: 0.68, // Wet reflective concrete floor inside warehouse!
    shadowLift: 0.42,
  });
  const trimTealMat = createAnimeMaterial({ color: 0x4d798a, wetness: 0.36 });
  const shutterMat = createAnimeMaterial({
    color: 0xc5d6dc,
    map: textures.corrugatedShutter,
    wetness: 0.38,
    rimStrength: 0.22,
  });
  const clearGlass = createAnimeGlassMaterial({ tint: 0xe2f7fa, opacity: 0.18, streakOpacity: 0.26 });

  // Wet concrete warehouse floor
  const whFloor = new THREE.Mesh(new THREE.BoxGeometry(whW - 0.1, 0.08, whD - 0.1), whFloorMat);
  whFloor.position.y = 0.04;
  whFloor.receiveShadow = true;
  wh.add(whFloor);

  // Glossy indoor water puddle sheets reflecting the golden sunbeams
  const indoorPuddleMat = createAnimeMaterial({
    color: 0xc4e6ec,
    wetness: 0.92,
    transparent: true,
    opacity: 0.62,
    rimStrength: 0.35,
  });
  for (const [px, pz, rx, rz] of [
    [0.85, 0.25, 1.3, 0.95],
    [-0.45, -0.75, 1.1, 0.85],
    [1.65, -0.95, 0.95, 0.72],
  ]) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), indoorPuddleMat);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(rx, rz, 1);
    p.position.set(px, 0.088, pz);
    wh.add(p);
  }

  // Back West wall (X = -2.75) with HIGH CLERESTORY WINDOW strip (y = 2.25..2.95) letting sunbeams stream in!
  const backLower = new THREE.Mesh(new THREE.BoxGeometry(wallT, 2.25, whD), whExtWallMat);
  backLower.position.set(-whW * 0.5 + wallT * 0.5, 1.125, 0);
  backLower.castShadow = true;
  backLower.receiveShadow = true;
  addEdgeOutline(backLower, 32);
  wh.add(backLower);

  const backHeader = new THREE.Mesh(new THREE.BoxGeometry(wallT, 0.35, whD), whExtWallMat);
  backHeader.position.set(-whW * 0.5 + wallT * 0.5, whH - 0.175, 0);
  wh.add(backHeader);

  // West high window glass + mullions
  const westGlass = new THREE.Mesh(new THREE.PlaneGeometry(whD - 0.8, 0.68), clearGlass);
  westGlass.rotation.y = Math.PI / 2;
  westGlass.position.set(-whW * 0.5 + wallT * 0.5, 2.58, 0);
  wh.add(westGlass);
  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.02, 0.72, 0.07), trimTealMat);
    post.position.set(-whW * 0.5 + wallT * 0.5, 2.58, i * 0.96);
    wh.add(post);
  }

  // North solid wall (Z = -2.4)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(whW, whH, wallT), whExtWallMat);
  northWall.position.set(0, whH * 0.5, -whD * 0.5 + wallT * 0.5);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  addEdgeOutline(northWall, 32);
  wh.add(northWall);

  // South wall (Z = +2.4) with HIGH CLERESTORY WINDOWS too!
  const southLower = new THREE.Mesh(new THREE.BoxGeometry(whW, 2.25, wallT), whExtWallMat);
  southLower.position.set(0, 1.125, whD * 0.5 - wallT * 0.5);
  southLower.castShadow = true;
  southLower.receiveShadow = true;
  addEdgeOutline(southLower, 32);
  wh.add(southLower);

  const southHeader = new THREE.Mesh(new THREE.BoxGeometry(whW, 0.35, wallT), whExtWallMat);
  southHeader.position.set(0, whH - 0.175, whD * 0.5 - wallT * 0.5);
  wh.add(southHeader);

  const southHighGlass = new THREE.Mesh(new THREE.PlaneGeometry(whW - 0.9, 0.68), clearGlass);
  southHighGlass.position.set(0, 2.58, whD * 0.5 - wallT * 0.5);
  wh.add(southHighGlass);
  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, wallT + 0.02), trimTealMat);
    post.position.set(i * 1.1, 2.58, whD * 0.5 - wallT * 0.5);
    wh.add(post);
  }

  // Front East wall (X = +2.75) with WIDE OPEN BAY (Z ∈ [-1.75, +1.75], Y ∈ [0, 2.65]) & HALF-RAISED ROLLER SHUTTER!
  const bayW = 3.5;
  const sidePillarW = (whD - bayW) * 0.5;
  for (const sz of [-whD * 0.5 + sidePillarW * 0.5, whD * 0.5 - sidePillarW * 0.5]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(wallT, whH, sidePillarW), whExtWallMat);
    pillar.position.set(whW * 0.5 - wallT * 0.5, whH * 0.5, sz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    addEdgeOutline(pillar, 32);
    wh.add(pillar);
  }
  const frontLintel = new THREE.Mesh(new THREE.BoxGeometry(wallT, whH - 2.65, bayW), whExtWallMat);
  frontLintel.position.set(whW * 0.5 - wallT * 0.5, 2.65 + (whH - 2.65) * 0.5, 0);
  addEdgeOutline(frontLintel, 32);
  wh.add(frontLintel);

  // Half-raised corrugated metal roller shutter (covers Y = 1.68 .. 2.65, leaving Y = 0 .. 1.68 wide open!)
  const shutterBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, bayW + 0.14), trimTealMat);
  shutterBox.position.set(whW * 0.5 + 0.02, 2.74, 0);
  addEdgeOutline(shutterBox, 30);
  wh.add(shutterBox);

  const shutterPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, bayW - 0.04), shutterMat);
  shutterPanel.position.set(whW * 0.5 - 0.06, 2.17, 0);
  shutterPanel.castShadow = true;
  addEdgeOutline(shutterPanel, 30);
  wh.add(shutterPanel);

  // Bottom handle bar of the half-raised shutter
  const shutterLip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, bayW - 0.02), trimTealMat);
  shutterLip.position.set(whW * 0.5 - 0.05, 1.68, 0);
  wh.add(shutterLip);

  // Co-op Exterior Signboard above roller shutter
  const coopSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.52, 3.2),
    createAnimeMaterial({ color: 0xffffff, map: textures.coopSign, wetness: 0.28 })
  );
  coopSign.position.set(whW * 0.5 + 0.06, 3.12, 0);
  addEdgeOutline(coopSign, 30);
  wh.add(coopSign);

  // Corrugated pitched metal roof + exposed interior caustic-lit ceiling & rafters!
  const roofPitch = 0.26;
  const roofSlopeW = (whD * 0.5 + 0.42) / Math.cos(roofPitch);
  const roofLen = whW + 0.65;
  const roofSlabGeom = new THREE.BoxGeometry(roofLen, 0.10, roofSlopeW);
  const roofF = new THREE.Mesh(roofSlabGeom, whRoofMat);
  roofF.position.set(0.06, whH + Math.tan(roofPitch) * (whD * 0.26) + 0.05, whD * 0.26);
  roofF.rotation.x = roofPitch;
  roofF.castShadow = true;
  roofF.receiveShadow = true;
  addEdgeOutline(roofF, 30);
  wh.add(roofF);

  const roofB = new THREE.Mesh(roofSlabGeom, whRoofMat);
  roofB.position.set(0.06, whH + Math.tan(roofPitch) * (whD * 0.26) + 0.05, -whD * 0.26);
  roofB.rotation.x = -roofPitch;
  roofB.castShadow = true;
  roofB.receiveShadow = true;
  addEdgeOutline(roofB, 30);
  wh.add(roofB);

  // Interior caustic-lit ceiling panels (underneath roof slopes, clearly visible from outside & Shot 8!)
  const ceilGeom = new THREE.PlaneGeometry(whW - 0.25, whD * 0.52);
  const ceilF = new THREE.Mesh(ceilGeom, whCeilingMat);
  ceilF.position.set(0, whH + 0.25, whD * 0.24);
  ceilF.rotation.x = Math.PI / 2 + roofPitch;
  wh.add(ceilF);

  const ceilB = new THREE.Mesh(ceilGeom, whCeilingMat);
  ceilB.position.set(0, whH + 0.25, -whD * 0.24);
  ceilB.rotation.x = Math.PI / 2 - roofPitch;
  wh.add(ceilB);

  // Exposed horizontal steel ceiling tie-beams + industrial enamel pendant lamps
  const beamMat = createAnimeMaterial({ color: 0x56727d, caustics: 0.4 });
  for (const bx of [-1.5, 0, 1.5]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.10, whD - 0.3), beamMat);
    beam.position.set(bx, whH - 0.05, 0);
    wh.add(beam);
  }
  const lampShadeMat = createAnimeMaterial({ color: 0x456b78, wetness: 0.3 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff4cf });
  for (const lx of [-0.9, 1.1]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 5), beamMat);
    cord.position.set(lx, whH - 0.28, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.14, 12, 1, true), lampShadeMat);
    shade.position.set(lx, whH - 0.54, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lampBulbMat);
    bulb.position.set(lx, whH - 0.58, 0);
    wh.add(cord, shade, bulb);
  }

  // --- WAREHOUSE INTERIOR FURNISHINGS (7.1) ---
  // A) Auction Price Blackboard (黑板拍卖价格) mounted prominently on interior back wall facing +X shutter!
  const blackboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 1.05, 1.65),
    createAnimeMaterial({ color: 0xffffff, map: textures.auctionBlackboard, wetness: 0.12, shadowLift: 0.52 })
  );
  blackboard.position.set(-whW * 0.5 + wallT + 0.04, 1.48, 0.05);
  addEdgeOutline(blackboard, 30);
  wh.add(blackboard);

  // B) Hanging Rubber Rain Boots (墙上挂着雨靴) on wooden peg rack on interior North wall
  const pegRail = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.09, 0.06),
    createAnimeMaterial({ color: PALETTE.woodWarm })
  );
  pegRail.position.set(-0.6, 1.42, -whD * 0.5 + wallT + 0.04);
  wh.add(pegRail);

  const bootColors = [0xf2c83d, 0xf2c83d, 0x3b5d78, 0x3b5d78, 0xd86b43, 0xd86b43];
  bootColors.forEach((bcol, idx) => {
    const bMat = createAnimeMaterial({ color: bcol, wetness: 0.55, rimStrength: 0.25 });
    const boot = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.34, 8), bMat);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.20), bMat);
    foot.position.set(0, -0.15, 0.05);
    boot.add(shaft, foot);
    boot.position.set(-1.18 + idx * 0.23, 1.18, -whD * 0.5 + wallT + 0.12);
    boot.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    addHullOutline(shaft, 0.008);
    wh.add(boot);
  });

  // C) White Horizontal Chest Freezer (冰柜) along interior North-East corner
  const freezerMat = createAnimeMaterial({ color: 0xf4f8f9, wetness: 0.32, shadowLift: 0.45 });
  const freezer = new THREE.Group();
  freezer.position.set(0.85, 0.08, -1.68);
  const fBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.86, 0.78), freezerMat);
  fBody.position.y = 0.43;
  fBody.castShadow = true;
  fBody.receiveShadow = true;
  addEdgeOutline(fBody, 30);
  const fLid = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.81), createAnimeMaterial({ color: 0xe6f0f2, wetness: 0.42 }));
  fLid.position.y = 0.88;
  addEdgeOutline(fLid, 30);
  const fHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.07), trimTealMat);
  fHandle.position.set(0, 0.86, 0.42);
  const fVent = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.02), createAnimeMaterial({ color: 0x6f8c96 }));
  fVent.position.set(0.45, 0.28, 0.40);
  freezer.add(fBody, fLid, fHandle, fVent);
  wh.add(freezer);

  // D) Industrial Platform Weighing Scale (磅秤) right near the open shutter!
  const scale = new THREE.Group();
  scale.position.set(1.32, 0.08, 0.98);
  scale.rotation.y = -0.32;
  const scaleBaseMat = createAnimeMaterial({ color: 0x4b7788, wetness: 0.35 });
  const sPlat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.56), scaleBaseMat);
  sPlat.position.y = 0.06;
  addEdgeOutline(sPlat, 30);
  const sCol = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.96, 8), scaleBaseMat);
  sCol.position.set(-0.24, 0.56, 0);
  const sHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.10, 14), createAnimeMaterial({ color: 0xf7f8f4 }));
  sHead.rotation.z = Math.PI / 2;
  sHead.position.set(-0.22, 1.06, 0);
  addHullOutline(sHead, 0.01);
  // Red scale pointer needle on dial face
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.025), createAnimeMaterial({ color: 0xd9483b }));
  needle.position.set(-0.16, 1.09, 0.02);
  needle.rotation.x = 0.55;
  // A fish crate resting right on the scale!
  const scaleCrate = createFishCrate(0xf4f8fa, { withIce: true, withFish: true });
  scaleCrate.position.set(0.04, 0.12, 0);
  scale.add(sPlat, sCol, sHead, needle, scaleCrate);
  wh.add(scale);

  // E) Stacks of White Plastic Fish Crates & Blue Baskets inside warehouse (成垛鱼箱)
  const crateStacks = [
    [-1.45, -1.55, 4, [0xf3f8fa, 0x4e96b8, 0xf3f8fa, 0xf3f8fa], true],
    [-1.45, -0.92, 3, [0x4e96b8, 0x4e96b8, 0xf3f8fa], true],
    [-0.45, 1.38, 4, [0xf3f8fa, 0xf3f8fa, 0x4e96b8, 0xf3f8fa], false],
    [0.25, 1.42, 3, [0x4e96b8, 0xf3f8fa, 0xf3f8fa], true],
    [-1.55, 1.25, 3, [0xf3f8fa, 0x4e96b8, 0x4e96b8], false],
    [0.12, -0.42, 2, [0xf3f8fa, 0xf3f8fa], true],
  ];
  for (const [cx, cz, count, cols, topIce] of crateStacks) {
    for (let k = 0; k < count; k++) {
      const isTop = k === count - 1;
      const cr = createFishCrate(cols[k % cols.length], {
        withIce: isTop && topIce,
        withFish: isTop && topIce && rng() > 0.35,
      });
      cr.position.set(cx + (rng() - 0.5) * 0.04, 0.08 + k * 0.245, cz + (rng() - 0.5) * 0.04);
      cr.rotation.y = (rng() - 0.5) * 0.16;
      wh.add(cr);
    }
  }

  // F) Scattered Translucent Ice Cubes across the wet warehouse floor (散落冰块)
  const iceCubeMat = createAnimeMaterial({
    color: 0xdff8fd,
    emissive: 0xc2f2fc,
    emissiveIntensity: 0.2,
    wetness: 0.9,
    transparent: true,
    opacity: 0.82,
  });
  const iceGeom = new THREE.BoxGeometry(0.08, 0.065, 0.08);
  for (let i = 0; i < 24; i++) {
    const ic = new THREE.Mesh(iceGeom, iceCubeMat);
    ic.position.set(-0.6 + rng() * 2.8, 0.11, -1.2 + rng() * 2.4);
    ic.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    const sc = 0.65 + rng() * 0.7;
    ic.scale.setScalar(sc);
    wh.add(ic);
  }

  // G) Pale-Golden Volumetric Sunbeam Light Shafts (室内淡金色光柱) streaming from high clerestory windows!
  const godRayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uColor: { value: new THREE.Color(0xfff0c2) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWp;

      float animeCloudShadow(vec2 xz, float t) {
        float cx = xz.x * 0.085 - t * 0.26;
        float cz = xz.y * 0.075 + t * 0.14;
        float softDrift = 0.5 + 0.5 * sin(cx + sin(cz * 1.3) * 0.7);
        float ambientCloud = smoothstep(0.68, 0.96, softDrift) * 0.22;
        float cycleT = mod(t, 64.0);
        float passShadow = 0.0;
        if (cycleT >= 48.2 && cycleT <= 54.6) {
          float u = (cycleT - 48.2) / 6.4;
          float front = mix(16.0, -16.0, u);
          float diag = xz.x * 0.75 - xz.y * 0.66;
          float d = diag - front;
          passShadow = exp(-(d * d) / 78.0) * sin(u * 3.14159265) * 0.78;
        }
        return clamp(ambientCloud + passShadow, 0.0, 0.88);
      }

      void main() {
        float cloud = animeCloudShadow(vWp.xz, uTime);
        float sunClear = 1.0 - cloud * 0.82;
        // Soft ribbon edges horizontally & gentle fade down toward floor
        float sideFade = sin(vUv.x * 3.14159265);
        float verticalFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.12, 1.0, vUv.y));
        // Subtle shimmering slanted rain/dust sparkles caught inside sunbeam!
        float mote = smoothstep(0.86, 0.98, sin(vUv.x * 26.0 + vUv.y * 34.0 + uTime * 3.8));
        float alpha = sideFade * sideFade * verticalFade * (0.28 + mote * 0.16) * sunClear;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  // 3 parallel pale-golden shafts slanting down from high West clerestory windows across interior fish crates!
  const beamConfigs = [
    { x: -1.1, y: 1.5, z: -0.95, w: 1.05, h: 3.1 },
    { x: -0.95, y: 1.52, z: 0.15, w: 1.15, h: 3.15 },
    { x: -1.05, y: 1.48, z: 1.15, w: 0.95, h: 3.0 },
  ];
  for (const bc of beamConfigs) {
    // Two crossed planes per sunbeam so it looks voluminous from every angle!
    const shaftA = new THREE.Mesh(new THREE.PlaneGeometry(bc.w, bc.h), godRayMat);
    shaftA.position.set(bc.x, bc.y, bc.z);
    shaftA.rotation.set(0.22, 0.12, 0.64);
    shaftA.renderOrder = 6;
    const shaftB = new THREE.Mesh(new THREE.PlaneGeometry(bc.w * 0.85, bc.h), godRayMat);
    shaftB.position.set(bc.x, bc.y, bc.z);
    shaftB.rotation.set(0.22, Math.PI * 0.52, 0.64);
    shaftB.renderOrder = 6;
    wh.add(shaftA, shaftB);
  }

  // =========================================================================
  // 2. FERRY WAITING ROOM (潮見港 乗船待合所)
  // Footprint: X ∈ [-11.0, -5.8], Z ∈ [+2.7, +6.7] (width 5.2, depth 4.0)
  // Floor-to-ceiling crystal-clear anime glass wrapping East (+X) and South (+Z) walls!
  // =========================================================================
  const wr = new THREE.Group();
  wr.name = 'waiting_room';
  wr.position.set(-8.4, QY, 4.7); // local X ∈ [-2.6, +2.6], Z ∈ [-2.0, +2.0]
  root.add(wr);

  const wrW = 5.2;
  const wrD = 4.0;
  const wrH = 2.65;

  const wrWallMat = createAnimeMaterial({ color: PALETTE.waitingWall, wetness: 0.2, shadowLift: 0.48 });
  const wrFrameMat = createAnimeMaterial({ color: PALETTE.waitingFrame, wetness: 0.36, rimStrength: 0.22 });
  const wrRoofMat = createAnimeMaterial({ color: 0x4f7e8a, wetness: 0.52, rimStrength: 0.28 });
  const wrFloorMat = createAnimeMaterial({ color: 0xe6e8e0, wetness: 0.15, shadowLift: 0.5 });
  const wrCeilMat = createAnimeMaterial({ color: 0xf4f7f5, caustics: 0.55, shadowLift: 0.52, side: THREE.DoubleSide });
  const wrGlassMat = createAnimeGlassMaterial({ tint: 0xdff6f8, opacity: 0.16, streakOpacity: 0.22 });

  // Clean pale floor slab + interior ceiling
  const wrFloor = new THREE.Mesh(new THREE.BoxGeometry(wrW - 0.08, 0.09, wrD - 0.08), wrFloorMat);
  wrFloor.position.y = 0.045;
  wrFloor.receiveShadow = true;
  wr.add(wrFloor);

  const wrCeil = new THREE.Mesh(new THREE.PlaneGeometry(wrW - 0.16, wrD - 0.16), wrCeilMat);
  wrCeil.rotation.x = Math.PI / 2;
  wrCeil.position.y = wrH - 0.05;
  wr.add(wrCeil);

  // Solid West back wall (X = -2.6) & North back wall (Z = -2.0)
  const wrWest = new THREE.Mesh(new THREE.BoxGeometry(0.16, wrH, wrD), wrWallMat);
  wrWest.position.set(-wrW * 0.5 + 0.08, wrH * 0.5, 0);
  wrWest.castShadow = true;
  wrWest.receiveShadow = true;
  addEdgeOutline(wrWest, 32);
  wr.add(wrWest);

  const wrNorth = new THREE.Mesh(new THREE.BoxGeometry(wrW, wrH, 0.16), wrWallMat);
  wrNorth.position.set(0, wrH * 0.5, -wrD * 0.5 + 0.08);
  wrNorth.castShadow = true;
  wrNorth.receiveShadow = true;
  addEdgeOutline(wrNorth, 32);
  wr.add(wrNorth);

  // Wrap-around FLOOR-TO-CEILING GLASS on East (+X) and South (+Z) facades with slim teal mullions!
  // Low concrete/teal kickboard curb (only 0.14u high so glass is truly floor-to-ceiling!)
  const eastCurb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, wrD), wrFrameMat);
  eastCurb.position.set(wrW * 0.5 - 0.07, 0.07, 0);
  const southCurb = new THREE.Mesh(new THREE.BoxGeometry(wrW, 0.14, 0.14), wrFrameMat);
  southCurb.position.set(0, 0.07, wrD * 0.5 - 0.07);
  wr.add(eastCurb, southCurb);

  // Upper transom beams
  const eastTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, wrD), wrFrameMat);
  eastTop.position.set(wrW * 0.5 - 0.07, wrH - 0.09, 0);
  const southTop = new THREE.Mesh(new THREE.BoxGeometry(wrW, 0.18, 0.14), wrFrameMat);
  southTop.position.set(0, wrH - 0.09, wrD * 0.5 - 0.07);
  wr.add(eastTop, southTop);

  // Vertical slender steel corner & mullion posts
  const mullionH = wrH - 0.32;
  const mullionY = 0.14 + mullionH * 0.5;
  for (const mz of [-1.92, -0.65, 0.65, 1.92]) {
    const mp = new THREE.Mesh(new THREE.BoxGeometry(0.08, mullionH, 0.08), wrFrameMat);
    mp.position.set(wrW * 0.5 - 0.07, mullionY, mz);
    mp.castShadow = true;
    wr.add(mp);
  }
  for (const mx of [-2.45, -1.15, 0.25, 1.55]) {
    const mp = new THREE.Mesh(new THREE.BoxGeometry(0.08, mullionH, 0.08), wrFrameMat);
    mp.position.set(mx, mullionY, wrD * 0.5 - 0.07);
    mp.castShadow = true;
    wr.add(mp);
  }
  // Thin horizontal mid-rail bar for anime architectural polish
  const eastBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, wrD - 0.12), wrFrameMat);
  eastBar.position.set(wrW * 0.5 - 0.07, 1.95, 0);
  const southBar = new THREE.Mesh(new THREE.BoxGeometry(wrW - 0.12, 0.045, 0.05), wrFrameMat);
  southBar.position.set(0, 1.95, wrD * 0.5 - 0.07);
  wr.add(eastBar, southBar);

  // Clear floor-to-ceiling glass sheets (East wall + South wall, with small open doorway gap on East south bay!)
  const eastGlass = new THREE.Mesh(new THREE.PlaneGeometry(wrD - 0.18, mullionH), wrGlassMat);
  eastGlass.rotation.y = Math.PI / 2;
  eastGlass.position.set(wrW * 0.5 - 0.07, mullionY, 0);
  eastGlass.renderOrder = 5;
  wr.add(eastGlass);

  const southGlass = new THREE.Mesh(new THREE.PlaneGeometry(wrW - 0.18, mullionH), wrGlassMat);
  southGlass.position.set(0, mullionY, wrD * 0.5 - 0.07);
  southGlass.renderOrder = 5;
  wr.add(southGlass);

  // Sloped shed roof with overhanging rain awning + Waiting Room Signboard
  const wrRoof = new THREE.Mesh(new THREE.BoxGeometry(wrW + 0.9, 0.14, wrD + 0.8), wrRoofMat);
  wrRoof.position.set(0.18, wrH + 0.12, 0.14);
  wrRoof.rotation.z = -0.09;
  wrRoof.castShadow = true;
  wrRoof.receiveShadow = true;
  addEdgeOutline(wrRoof, 30);
  wr.add(wrRoof);

  const wrSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.44, 2.3),
    createAnimeMaterial({ color: 0xffffff, map: textures.waitingSign, wetness: 0.3 })
  );
  wrSign.position.set(wrW * 0.5 + 0.55, wrH + 0.02, 0.1);
  addEdgeOutline(wrSign, 30);
  wr.add(wrSign);

  // --- WAITING ROOM INTERIOR FURNISHINGS (7.2) ---
  const benchWoodMat = createAnimeMaterial({
    color: 0xd3a470,
    map: textures.woodPlank,
    wetness: 0.14,
    shadowLift: 0.5,
  });
  const benchLegMat = createAnimeMaterial({ color: 0x45636e });

  const makeWoodBench = (len) => {
    const b = new THREE.Group();
    // Slatted seat + slatted backrest
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.13), benchWoodMat);
      slat.position.set(0, 0.44, -0.15 + s * 0.15);
      slat.castShadow = true;
      addEdgeOutline(slat, 35, PALETTE.inkSoft, 0.45);
      b.add(slat);
    }
    for (let s = 0; s < 2; s++) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.04), benchWoodMat);
      back.position.set(0, 0.68 + s * 0.18, -0.23);
      back.rotation.x = -0.14;
      addEdgeOutline(back, 35, PALETTE.inkSoft, 0.45);
      b.add(back);
    }
    for (const lx of [-len * 0.4, len * 0.4]) {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), benchLegMat);
      legF.position.set(lx, 0.22, 0.16);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), benchLegMat);
      legB.position.set(lx, 0.44, -0.21);
      b.add(legF, legB);
    }
    return b;
  };

  // Two warm slatted wooden benches (one facing East glass, one facing South glass!)
  const bench1 = makeWoodBench(2.15);
  bench1.position.set(-1.1, 0.09, 0.35);
  bench1.rotation.y = Math.PI / 2;
  wr.add(bench1);

  const bench2 = makeWoodBench(2.05);
  bench2.position.set(0.55, 0.09, -1.05);
  wr.add(bench2);

  // Faded Ferry Timetable posted on the interior West wall (clearly visible through East glass!)
  const timetable = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 1.05, 0.80),
    createAnimeMaterial({ color: 0xffffff, map: textures.ferryTimetable, shadowLift: 0.56 })
  );
  timetable.position.set(-wrW * 0.5 + 0.18, 1.56, 0.32);
  addEdgeOutline(timetable, 30, PALETTE.inkSoft, 0.5);
  wr.add(timetable);

  // Slightly Crooked Wall Clock (略微歪斜的挂钟) mounted on interior North wall (visible through South & East glass!)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(0.38, 1.98, -wrD * 0.5 + 0.19);
  clockGroup.rotation.z = -0.135; // ~7.7 degrees charmingly crooked!
  const clockRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.07, 20),
    createAnimeMaterial({ color: 0x5c4738 })
  );
  clockRim.rotation.x = Math.PI / 2;
  addHullOutline(clockRim, 0.008);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.25, 20),
    createAnimeMaterial({ color: 0xffffff, map: textures.wallClock, shadowLift: 0.65 })
  );
  clockFace.position.z = 0.04;
  // Clock hands pivoted at center (animated in update!)
  const handMat = new THREE.MeshBasicMaterial({ color: 0x263f4c });
  const secMat = new THREE.MeshBasicMaterial({ color: 0xd44b3c });
  const hourPivot = new THREE.Group();
  hourPivot.position.z = 0.046;
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.01), handMat);
  hourHand.position.y = 0.05;
  hourPivot.add(hourHand);

  const minPivot = new THREE.Group();
  minPivot.position.z = 0.050;
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.18, 0.01), handMat);
  minHand.position.y = 0.075;
  minPivot.add(minHand);

  const secPivot = new THREE.Group();
  secPivot.position.z = 0.054;
  const secHand = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.20, 0.008), secMat);
  secHand.position.y = 0.08;
  secPivot.add(secHand);

  clockGroup.add(clockRim, clockFace, hourPivot, minPivot, secPivot);
  wr.add(clockGroup);

  // Small wooden side counter in the NW corner holding the Vintage Radio, Kettle & Lush Potted Pothos!
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.64), benchWoodMat);
  counter.position.set(-1.62, 0.09 + 0.36, -1.48);
  counter.castShadow = true;
  counter.receiveShadow = true;
  addEdgeOutline(counter, 30);
  wr.add(counter);

  // Vintage Tabletop Radio (老式收音机) on the counter
  const radio = new THREE.Group();
  radio.position.set(-1.25, 0.81, -1.42);
  radio.rotation.y = 0.28;
  const rBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.28, 0.20),
    createAnimeMaterial({ color: 0x8f6646, shadowLift: 0.45 })
  );
  rBody.position.y = 0.14;
  addEdgeOutline(rBody, 30);
  const rGrille = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.18, 0.02),
    createAnimeMaterial({ color: 0xe6dec8 })
  );
  rGrille.position.set(-0.08, 0.14, 0.10);
  // Warm softly glowing tuning dial window
  const rDial = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xffe49c })
  );
  rDial.position.set(0.12, 0.18, 0.10);
  const rKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8), createAnimeMaterial({ color: 0x3b4e57 }));
  rKnob.rotation.x = Math.PI / 2;
  rKnob.position.set(0.12, 0.09, 0.11);
  // Tilted chrome telescoping antenna
  const rAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.52, 5), createAnimeMaterial({ color: 0xdbe8ec }));
  rAnt.position.set(-0.18, 0.48, -0.04);
  rAnt.rotation.z = 0.26;
  radio.add(rBody, rGrille, rDial, rKnob, rAnt);
  wr.add(radio);

  // Hot Water Kettle / Thermos Pot (角落热水壶) beside the radio
  const kettle = new THREE.Group();
  kettle.position.set(-1.92, 0.81, -1.46);
  const kBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.34, 12),
    createAnimeMaterial({ color: 0x9ac6cd, wetness: 0.35 })
  );
  kBody.position.y = 0.17;
  addHullOutline(kBody, 0.008);
  const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12), createAnimeMaterial({ color: 0xf4f7f5 }));
  kLid.position.y = 0.35;
  const kSpout = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.09), createAnimeMaterial({ color: 0x3c525c }));
  kSpout.position.set(0, 0.29, 0.11);
  kettle.add(kBody, kLid, kSpout);
  wr.add(kettle);

  // Lush Potted Pothos Plant (角落一盆绿萝) on a small stool in the sunlit SE/SW corner!
  const pothos = new THREE.Group();
  pothos.position.set(-2.05, 0.09, 1.35);
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.44, 10), benchWoodMat);
  stool.position.y = 0.22;
  addEdgeOutline(stool, 35);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.20, 0.14, 0.28, 12),
    createAnimeMaterial({ color: 0xc97b58, wetness: 0.15 })
  );
  pot.position.y = 0.58;
  addHullOutline(pot, 0.009);
  pothos.add(stool, pot);

  // Cascading heart-shaped anime pothos vines & leaves!
  const leafMatA = createAnimeMaterial({ color: 0x5fb86d, side: THREE.DoubleSide, rimStrength: 0.25 });
  const leafMatB = createAnimeMaterial({ color: 0x82cf78, side: THREE.DoubleSide, rimStrength: 0.25 });
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.09, 0.05, 0.09, 0.16, 0, 0.22);
  leafShape.bezierCurveTo(-0.09, 0.16, -0.09, 0.05, 0, 0);
  const leafGeom = new THREE.ShapeGeometry(leafShape, 6);

  for (let v = 0; v < 7; v++) {
    const ang = (v / 7) * Math.PI * 2 + 0.3;
    const leaves = 5;
    for (let l = 0; l < leaves; l++) {
      const f = l / (leaves - 1);
      const leaf = new THREE.Mesh(leafGeom, (v + l) % 2 === 0 ? leafMatA : leafMatB);
      const rad = 0.08 + f * 0.22;
      const ly = 0.78 + Math.sin(f * Math.PI * 0.7) * 0.12 - f * f * 0.36;
      leaf.position.set(Math.cos(ang) * rad, ly, Math.sin(ang) * rad);
      leaf.rotation.set(0.55 + f * 0.8, -ang + Math.PI * 0.5, (rng() - 0.5) * 0.3);
      leaf.scale.setScalar(0.85 - f * 0.2);
      pothos.add(leaf);
    }
  }
  wr.add(pothos);

  // =========================================================================
  // DETERMINISTIC UPDATE (Ticking slightly crooked waiting room wall clock!)
  // =========================================================================
  function update(t) {
    // Afternoon after-school time ~ 4:12 PM ticking forward deterministically with t!
    const baseSec = 16 * 3600 + 12 * 60 + 25 + t;
    const sec = baseSec % 60;
    const min = (baseSec / 60) % 60;
    const hr = (baseSec / 3600) % 12;
    secPivot.rotation.z = -(sec / 60) * Math.PI * 2;
    minPivot.rotation.z = -(min / 60) * Math.PI * 2;
    hourPivot.rotation.z = -(hr / 12) * Math.PI * 2;
  }

  return {
    root,
    warehouse: wh,
    waitingRoom: wr,
    update,
  };
}
