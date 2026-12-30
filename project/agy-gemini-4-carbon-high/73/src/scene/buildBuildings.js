import * as THREE from '../vendor/three.module.min.js';
import {
  createToonMaterial,
  createClearGlassMaterial,
} from '../materials/toonMaterials.js';
import {
  createAuctionBlackboardTexture,
  createTimetableTexture,
  createClockTexture,
  createWarehouseSignTexture,
} from '../textures/proceduralTextures.js';
import { createSunbeamMaterial } from '../shaders/waterShader.js';

/**
 * Helper to create a detailed plastic fish crate or styrofoam fish box.
 */
export function createFishCrateMesh(matWhite, matBlue, isBlue = false, hasIce = false, matIce = null) {
  const g = new THREE.Group();
  const mat = isBlue ? matBlue : matWhite;
  const w = 0.72;
  const h = 0.30;
  const d = 0.48;

  // Hollow open-top crate or lidded styrofoam box
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), mat);
  base.position.y = 0.025;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const wallFB = new THREE.BoxGeometry(w, h, 0.05);
  const wallLR = new THREE.BoxGeometry(0.05, h, d - 0.10);
  for (const sz of [-d * 0.5 + 0.025, d * 0.5 - 0.025]) {
    const m = new THREE.Mesh(wallFB, mat);
    m.position.set(0, h * 0.5, sz);
    m.castShadow = true;
    g.add(m);
  }
  for (const sx of [-w * 0.5 + 0.025, w * 0.5 - 0.025]) {
    const m = new THREE.Mesh(wallLR, mat);
    m.position.set(sx, h * 0.5, 0);
    m.castShadow = true;
    g.add(m);
  }

  if (hasIce && matIce) {
    const iceBed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.11, 0.10, d - 0.11), matIce);
    iceBed.position.y = 0.14;
    g.add(iceBed);
  }
  return g;
}

/**
 * Builds the Fishermen's Cooperative Warehouse (渔协仓库) with half-raised roller shutter & rich interior,
 * and the Harbor Waiting Room (候船室) with floor-to-ceiling clear glass windows & detailed interior.
 */
export function buildBuildings(scene) {
  const root = new THREE.Group();
  root.name = 'HarborBuildings';

  const DECK_Y = 1.35;

  // Shared materials
  const matWallSlate = createToonMaterial({ color: 0xd5e2e4, wetness: 0.25, warmRim: 0.16 });
  const matInnerWall = createToonMaterial({ color: 0xc8d8da, wetness: 0.1, warmRim: 0.08 });
  const matCeilingCaustic = createToonMaterial({
    color: 0xdbe7e8,
    caustics: 1.0, // Shimmering water reflections on warehouse ceiling!
    warmRim: 0.05,
  });
  const matRoofMetal = createToonMaterial({ color: 0x567887, wetness: 0.65, warmRim: 0.24 });
  const matShutter = createToonMaterial({ color: 0x99aeb5, wetness: 0.2, warmRim: 0.15 });
  const matRust = createToonMaterial({ color: 0x7c513d, wetness: 0.25, warmRim: 0.12 });
  const matWhiteBox = createToonMaterial({ color: 0xf4f8f8, wetness: 0.45, warmRim: 0.18 });
  const matBlueCrate = createToonMaterial({ color: 0x2f7eb0, wetness: 0.45, warmRim: 0.18 });
  const matWood = createToonMaterial({ color: 0x966e4c, warmRim: 0.14 });
  const matDarkWood = createToonMaterial({ color: 0x6b4b34, warmRim: 0.10 });
  const matIce = createToonMaterial({
    color: 0xdbf6fa,
    transparent: true,
    opacity: 0.78,
    wetness: 0.9,
    warmRim: 0.35,
  });
  const glassClear = createClearGlassMaterial({ tint: 0xe3f6f8, opacity: 0.17 });
  const sunbeamMat = createSunbeamMaterial(0.20);

  // =========================================================================
  // 1. Fishermen's Cooperative Warehouse (渔协仓库, Section 7.1)
  // Footprint: x in [-16.8, -9.2], z in [-0.2, 8.2], deck at y = 1.35
  // =========================================================================
  {
    const wh = new THREE.Group();
    wh.name = 'FishCoopWarehouse';
    wh.position.set(-13.0, DECK_Y, 4.0); // Local origin at center of 7.6 x 8.4 footprint

    const W = 7.6;
    const D = 8.4;
    const H = 4.6;

    // Wet concrete warehouse floor slightly raised (+0.03)
    const floorMat = createToonMaterial({ color: 0xb9cacd, wetness: 0.88, warmRim: 0.1 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.06, D - 0.1), floorMat);
    floor.position.y = 0.03;
    floor.receiveShadow = true;
    wh.add(floor);

    // Back wall (-x, x = -W/2) with high clerestory window cutouts
    const backLower = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, D), matWallSlate);
    backLower.position.set(-W * 0.5 + 0.11, 1.6, 0);
    backLower.castShadow = true;
    backLower.receiveShadow = true;
    wh.add(backLower);

    // Back wall upper header above high clerestory windows
    const backTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, D), matWallSlate);
    backTop.position.set(-W * 0.5 + 0.11, H - 0.275, 0);
    wh.add(backTop);

    // Mullion pillars between high clerestory windows (高窗)
    for (const mz of [-3.6, -1.2, 1.2, 3.6]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.55), matWallSlate);
      pil.position.set(-W * 0.5 + 0.11, 3.62, mz);
      wh.add(pil);
    }

    // North wall (-z) & South wall (+z) with high clerestory window on South sunny side!
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.22), matInnerWall);
    northWall.position.set(0, H * 0.5, -D * 0.5 + 0.11);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    wh.add(northWall);

    const southLower = new THREE.Mesh(new THREE.BoxGeometry(W, 3.25, 0.22), matWallSlate);
    southLower.position.set(0, 1.625, D * 0.5 - 0.11);
    southLower.castShadow = true;
    southLower.receiveShadow = true;
    wh.add(southLower);

    const southTop = new THREE.Mesh(new THREE.BoxGeometry(W, 0.50, 0.22), matWallSlate);
    southTop.position.set(0, H - 0.25, D * 0.5 - 0.11);
    wh.add(southTop);

    for (const mx of [-3.1, -0.8, 1.5, 3.4]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.90, 0.22), matWallSlate);
      pil.position.set(mx, 3.68, D * 0.5 - 0.11);
      wh.add(pil);
    }

    // East Front Wall (+x, facing quay): wide doorway opening (z in [-2.8, +2.8], width 5.6m!)
    for (const sideZ of [-3.5, 3.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, 1.4), matWallSlate);
      col.position.set(W * 0.5 - 0.12, H * 0.5, sideZ);
      col.castShadow = true;
      col.receiveShadow = true;
      wh.add(col);
    }
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 5.6), matWallSlate);
    frontHeader.position.set(W * 0.5 - 0.12, H - 0.425, 0);
    frontHeader.castShadow = true;
    wh.add(frontHeader);

    // Half-Rolled-Up Corrugated Steel Roller Shutter Door (仓库卷帘门半拉起，露出内部空间)
    // Open below y = 2.35; corrugated slats visible from y = 2.35 to 3.75!
    const shutterGroup = new THREE.Group();
    const slatCount = 11;
    for (let s = 0; s < slatCount; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 5.54), matShutter);
      slat.position.set(W * 0.5 - 0.14 + (s % 2) * 0.015, 2.40 + s * 0.125, 0);
      slat.castShadow = true;
      shutterGroup.add(slat);
    }
    const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 5.56), matRust);
    bottomBar.position.set(W * 0.5 - 0.14, 2.33, 0);
    shutterGroup.add(bottomBar);

    const hoodBox = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.65, 14), matShutter);
    hoodBox.rotation.x = Math.PI / 2;
    hoodBox.position.set(W * 0.5 - 0.24, 3.82, 0);
    shutterGroup.add(hoodBox);
    wh.add(shutterGroup);

    // Warehouse Signboard above roller shutter
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.68, 4.4),
      createToonMaterial({ map: createWarehouseSignTexture(), warmRim: 0.12 })
    );
    signBoard.position.set(W * 0.5 + 0.03, H - 0.42, 0);
    wh.add(signBoard);

    // Ceiling receiving shimmering water caustics (天花板上有来自水面的粼粼反光，缓慢摇曳)
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, D - 0.2), matCeilingCaustic);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H - 0.04;
    wh.add(ceiling);

    // Gabled Corrugated Metal Roof
    for (const s of [-1, 1]) {
      const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.12, D + 0.6), matRoofMetal);
      roofSlope.position.set(s * W * 0.25, H + 0.48, 0);
      roofSlope.rotation.z = -s * 0.26;
      roofSlope.castShadow = true;
      roofSlope.receiveShadow = true;
      wh.add(roofSlope);
    }
    // Gable end triangles approximated cleanly by stepped collar beam
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, D + 0.55), matRoofMetal);
    ridgeCap.position.set(0, H + 0.88, 0);
    wh.add(ridgeCap);

    // Interior Fill PointLight so every indoor prop is crisp & readable through the half-raised shutter
    const whLight = new THREE.PointLight(0xeef9fa, 1.35, 11.0, 1.4);
    whLight.position.set(0.4, 3.2, 0.2);
    wh.add(whLight);

    // --- Warehouse Interior Furnishings (Section 7.1) ---
    // (a) Auction Chalkboard on back wall facing the open shutter (黑板上写着拍卖价格)
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 2.45), matDarkWood);
    boardFrame.position.set(-W * 0.5 + 0.26, 2.15, -0.5);
    wh.add(boardFrame);
    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.30, 1.40),
      createToonMaterial({ map: createAuctionBlackboardTexture(), warmRim: 0.05 })
    );
    boardFace.rotation.y = Math.PI / 2;
    boardFace.position.set(-W * 0.5 + 0.31, 2.15, -0.5);
    wh.add(boardFace);

    // (b) Rain Boots hanging on wall pegs (墙上挂着雨靴)
    const matBoot = createToonMaterial({ color: 0x244659, wetness: 0.5 });
    const matBootSole = createToonMaterial({ color: 0xd9b343 });
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.3), matWood);
    rackBar.position.set(-W * 0.5 + 0.26, 1.78, 2.05);
    wh.add(rackBar);
    for (const bz of [1.72, 2.05, 2.38]) {
      const bootGroup = new THREE.Group();
      bootGroup.position.set(-W * 0.5 + 0.34, 1.65, bz);
      bootGroup.rotation.x = 0.12;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.38, 10), matBoot);
      shaft.position.y = -0.15;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.13), matBoot);
      foot.position.set(0.05, 0.04, 0);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.03, 0.14), matBootSole);
      sole.position.set(0.05, 0.10, 0);
      bootGroup.add(shaft, foot, sole);
      wh.add(bootGroup);
    }

    // (c) Commercial Chest Freezer (冰柜)
    const freezer = new THREE.Group();
    freezer.position.set(-1.9, 0.06, -2.7);
    const fzBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.08, 1.05), matWhiteBox);
    fzBody.position.y = 0.54;
    fzBody.castShadow = true;
    freezer.add(fzBody);
    const fzLid = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.10, 1.09),
      createToonMaterial({ color: 0xdbe6e8, wetness: 0.4 })
    );
    fzLid.position.y = 1.12;
    freezer.add(fzLid);
    for (const hx of [-0.45, 0.45]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), matShutter);
      handle.position.set(hx, 1.10, 0.56);
      freezer.add(handle);
    }
    const fzLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x69f0b9 })
    );
    fzLed.position.set(0.76, 0.22, 0.53);
    freezer.add(fzLed);
    wh.add(freezer);

    // (d) Vintage Dial Platform Scale (磅秤)
    const scaleG = new THREE.Group();
    scaleG.position.set(0.35, 0.06, -1.55);
    const matScaleGreen = createToonMaterial({ color: 0x457873, wetness: 0.3 });
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.75), matScaleGreen);
    plat.position.y = 0.06;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 10), matScaleGreen);
    post.position.set(-0.26, 0.62, 0);
    const dialHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 16), matScaleGreen);
    dialHousing.rotation.z = Math.PI / 2;
    dialHousing.position.set(-0.24, 1.24, 0);
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.20, 16),
      createToonMaterial({ color: 0xf7f8f2 })
    );
    dialFace.rotation.y = Math.PI / 2;
    dialFace.position.set(-0.19, 1.24, 0);
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.15, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xc93b2b })
    );
    needle.position.set(-0.18, 1.28, 0.03);
    needle.rotation.x = 0.65;
    scaleG.add(plat, post, dialHousing, dialFace, needle);
    wh.add(scaleG);

    // (e) Tall Stacks of White Styrofoam Fish Boxes & Blue Turnover Crates (室内堆有成垛鱼箱)
    const crateStacks = [
      { x: -1.9, z: 0.9, count: 4, blueMask: [false, false, true, false], ry: 0.06 },
      { x: -1.8, z: 1.55, count: 3, blueMask: [true, true, false], ry: -0.05 },
      { x: -0.95, z: 1.2, count: 2, blueMask: [false, true], ry: 0.12 },
      { x: 0.65, z: 2.15, count: 3, blueMask: [true, false, false], ry: -0.08 },
      { x: 1.45, z: 2.05, count: 2, blueMask: [false, true], ry: 0.16 },
    ];
    for (const st of crateStacks) {
      for (let c = 0; c < st.count; c++) {
        const cr = createFishCrateMesh(
          matWhiteBox,
          matBlueCrate,
          st.blueMask[c],
          c === st.count - 1,
          matIce
        );
        cr.position.set(st.x + (c % 2) * 0.03, 0.06 + c * 0.30, st.z);
        cr.rotation.y = st.ry + c * 0.03;
        wh.add(cr);
      }
    }

    // (f) Glossy Wet Floor Water Stains & Scattered Ice Cubes (地面有反光水渍与散落冰块)
    const indoorPuddleMat = createToonMaterial({
      color: 0x7cb9c4,
      transparent: true,
      opacity: 0.52,
      wetness: 1.0,
    });
    for (const [px, pz, r] of [
      [0.4, 0.2, 1.35],
      [1.3, 1.1, 0.95],
      [-0.6, -0.8, 1.05],
    ]) {
      const wp = new THREE.Mesh(new THREE.CircleGeometry(r, 18), indoorPuddleMat);
      wp.rotation.x = -Math.PI / 2;
      wp.position.set(px, 0.068, pz);
      wh.add(wp);
    }

    // Scattered translucent ice cubes around crates & scale
    const iceGeom = new THREE.BoxGeometry(0.09, 0.075, 0.09);
    const iceCoords = [
      [0.2, 0.5], [0.35, 0.42], [0.48, 0.62], [0.12, 0.74], [-0.35, 0.88],
      [-0.52, 1.02], [0.75, 1.35], [0.92, 1.24], [1.08, 1.48], [0.58, -0.95],
      [0.72, -1.12], [-0.15, -1.25], [1.35, 0.78], [0.05, 1.18],
    ];
    iceCoords.forEach(([ix, iz], idx) => {
      const cube = new THREE.Mesh(iceGeom, matIce);
      cube.position.set(ix, 0.095, iz);
      cube.rotation.set(idx * 0.2, idx * 0.7, idx * 0.15);
      cube.scale.setScalar(0.8 + (idx % 3) * 0.25);
      wh.add(cube);
    });

    // (g) Pale-Golden Volumetric Sunbeams slanting from High Clerestory Windows (高窗淡金色光柱)
    for (const bz of [-1.2, 1.1]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 4.4), sunbeamMat);
      beam.position.set(-0.35, 2.1, bz);
      beam.rotation.z = 0.52;
      beam.rotation.y = 0.18;
      beam.renderOrder = 6;
      wh.add(beam);

      // Crossed perpendicular plane so volumetric shaft reads from any camera orbit angle
      const beamCross = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 4.4), sunbeamMat);
      beamCross.position.copy(beam.position);
      beamCross.rotation.z = 0.52;
      beamCross.rotation.y = Math.PI * 0.5 + 0.18;
      beamCross.renderOrder = 6;
      wh.add(beamCross);
    }

    root.add(wh);
  }

  // =========================================================================
  // 2. Harbor Waiting Room (候船室, Section 7.2)
  // Footprint: x in [-16.0, -9.6], z in [-8.6, -2.0], deck at y = 1.35
  // Features floor-to-ceiling clear glass windows on East (+x) and South (+z) walls!
  // =========================================================================
  {
    const wr = new THREE.Group();
    wr.name = 'WaitingRoom';
    wr.position.set(-12.8, DECK_Y, -5.3); // 6.4 x 6.6 footprint

    const W = 6.2;
    const D = 6.4;
    const H = 3.45;

    const matSeafoamWall = createToonMaterial({ color: 0xe4f0ee, wetness: 0.2, warmRim: 0.18 });
    const matTileFloor = createToonMaterial({ color: 0xd8dfd8, wetness: 0.15 });
    const matRoofTile = createToonMaterial({ color: 0x456978, wetness: 0.65, warmRim: 0.22 });

    // Raised indoor floor slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, D), matTileFloor);
    floor.position.y = 0.06;
    floor.receiveShadow = true;
    wr.add(floor);

    // Solid Back Wall (-x) and North Wall (-z) so posters, clock & furniture stand out clearly
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.20, H, D), matSeafoamWall);
    backWall.position.set(-W * 0.5 + 0.10, H * 0.5, 0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    wr.add(backWall);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.20), matSeafoamWall);
    northWall.position.set(0, H * 0.5, -D * 0.5 + 0.10);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    wr.add(northWall);

    // Floor-to-Ceiling Glass Facades on East (+x, facing boats) and South (+z, facing street)!
    // Corner wooden/steel mullions + top header beam
    const headerE = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, D), matSeafoamWall);
    headerE.position.set(W * 0.5 - 0.11, H - 0.17, 0);
    wr.add(headerE);

    const headerS = new THREE.Mesh(new THREE.BoxGeometry(W, 0.34, 0.22), matSeafoamWall);
    headerS.position.set(0, H - 0.17, D * 0.5 - 0.11);
    wr.add(headerS);

    // Slim vertical timber window mullions on East wall (with open doorway at z in [1.4, 2.6])
    for (const mz of [-3.1, -1.6, -0.1, 1.35, 2.65, 3.1]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, H - 0.3, 0.12), matWood);
      mul.position.set(W * 0.5 - 0.10, (H - 0.3) * 0.5 + 0.12, mz);
      mul.castShadow = true;
      wr.add(mul);
    }
    // East Floor-to-Ceiling Clear Glass panes (z in [-3.1, +1.35])
    const eastGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.42, H - 0.44), glassClear);
    eastGlass.rotation.y = Math.PI / 2;
    eastGlass.position.set(W * 0.5 - 0.10, (H - 0.3) * 0.5 + 0.08, -0.88);
    eastGlass.renderOrder = 7;
    wr.add(eastGlass);

    // Slim vertical mullions & Floor-to-Ceiling Clear Glass on South wall
    for (const mx of [-2.9, -1.1, 0.8, 2.9]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.12, H - 0.3, 0.14), matWood);
      mul.position.set(mx, (H - 0.3) * 0.5 + 0.12, D * 0.5 - 0.10);
      mul.castShadow = true;
      wr.add(mul);
    }
    const southGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.35, H - 0.44), glassClear);
    southGlass.position.set(0, (H - 0.3) * 0.5 + 0.08, D * 0.5 - 0.10);
    southGlass.renderOrder = 7;
    wr.add(southGlass);

    // Overhanging Pitched Hip/Gable Coastal Roof
    const ceilingSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.12, D + 0.7), matSeafoamWall);
    ceilingSlab.position.y = H + 0.04;
    ceilingSlab.castShadow = true;
    wr.add(ceilingSlab);

    for (const s of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.12, D + 0.85), matRoofTile);
      slope.position.set(s * W * 0.25, H + 0.45, 0);
      slope.rotation.z = -s * 0.25;
      slope.castShadow = true;
      wr.add(slope);
    }

    // Warm interior bounce light so benches, radio, kettle, pothos & clock shine clearly through glass
    const wrLight = new THREE.PointLight(0xfff6e5, 1.25, 9.5, 1.4);
    wrLight.position.set(0.2, 2.6, 0.0);
    wr.add(wrLight);

    // --- Waiting Room Interior Props (Section 7.2) ---
    // (a) Two Wooden Slatted Benches (室内放置木长椅)
    const buildWoodenBench = (bx, bz, ry) => {
      const bg = new THREE.Group();
      bg.position.set(bx, 0.12, bz);
      bg.rotation.y = ry;
      for (let s = 0; s < 3; s++) {
        const seatSlat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 0.16), matWood);
        seatSlat.position.set(0, 0.44, -0.18 + s * 0.18);
        seatSlat.castShadow = true;
        bg.add(seatSlat);
      }
      for (let b = 0; b < 2; b++) {
        const backSlat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.15, 0.04), matWood);
        backSlat.position.set(0, 0.68 + b * 0.20, -0.26);
        bg.add(backSlat);
      }
      for (const lx of [-0.85, 0, 0.85]) {
        const legF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), matDarkWood);
        legF.position.set(lx, 0.22, 0.18);
        const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), matDarkWood);
        legB.position.set(lx, 0.48, -0.24);
        bg.add(legF, legB);
      }
      wr.add(bg);
    };
    buildWoodenBench(-1.35, -0.5, Math.PI / 2);
    buildWoodenBench(0.45, -1.65, 0);

    // (b) Faded Ferry Timetable Poster on back wall (墙上贴着褪色的航班时刻表)
    const timetable = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.52),
      createToonMaterial({ map: createTimetableTexture(), warmRim: 0.04 })
    );
    timetable.rotation.y = Math.PI / 2;
    timetable.position.set(-W * 0.5 + 0.22, 1.88, 0.85);
    wr.add(timetable);

    // (c) Slightly Crooked Wall Clock (墙上的挂钟略微歪斜)
    const clockGroup = new THREE.Group();
    clockGroup.position.set(-W * 0.5 + 0.24, 2.38, -0.95);
    clockGroup.rotation.y = Math.PI / 2;
    clockGroup.rotation.z = -0.14; // Distinct ~8-degree crooked tilt!

    const clockRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.08, 22),
      createToonMaterial({ color: 0x4b636e })
    );
    clockRim.rotation.x = Math.PI / 2;
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 22),
      createToonMaterial({ map: createClockTexture(), warmRim: 0.05 })
    );
    clockFace.position.z = 0.045;
    // 3D Hour & Minute hands (pointing around 16:12 after-school afternoon!)
    const handMat = new THREE.MeshBasicMaterial({ color: 0x203138 });
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.01), handMat);
    hourHand.position.set(0.06, -0.04, 0.052);
    hourHand.rotation.z = -2.15;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.23, 0.01), handMat);
    minHand.position.set(0.07, 0.06, 0.055);
    minHand.rotation.z = -0.78;
    clockGroup.add(clockRim, clockFace, hourHand, minHand);
    wr.add(clockGroup);

    // (d) Vintage Analog Radio on a small side table (放置一台老式收音机)
    const sideTable = new THREE.Group();
    sideTable.position.set(-1.35, 0.12, 1.35);
    const tblTop = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.65), matWood);
    tblTop.position.y = 0.58;
    sideTable.add(tblTop);
    for (const [lx, lz] of [
      [-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.06), matDarkWood);
      leg.position.set(lx, 0.29, lz);
      sideTable.add(leg);
    }

    const radio = new THREE.Group();
    radio.position.set(0.02, 0.61, 0.0);
    radio.rotation.y = 0.42;
    const radioBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.26, 0.16),
      createToonMaterial({ color: 0x3b4e54, warmRim: 0.2 })
    );
    radioBody.position.y = 0.13;
    const radioGrille = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.02),
      createToonMaterial({ color: 0xc2b9a7 })
    );
    radioGrille.position.set(-0.07, 0.12, 0.085);
    const radioDial = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.09, 0.02),
      createToonMaterial({ color: 0xfff3c4, emissive: 0xffd275, emissiveIntensity: 0.45 })
    );
    radioDial.position.set(0.11, 0.16, 0.085);
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.012, 0.48, 6),
      createToonMaterial({ color: 0xd8e2e5 })
    );
    antenna.position.set(-0.12, 0.44, -0.03);
    antenna.rotation.z = -0.32;
    radio.add(radioBody, radioGrille, radioDial, antenna);
    sideTable.add(radio);
    wr.add(sideTable);

    // (e) Corner Hot-Water Kettle & Potted Trailing Pothos Plant (角落有热水壶和一盆绿萝)
    const cornerStand = new THREE.Group();
    cornerStand.position.set(-2.15, 0.12, -2.35);
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.76, 0.72), matWood);
    cabinet.position.y = 0.38;
    cabinet.castShadow = true;
    cornerStand.add(cabinet);

    // Hot-water kettle (热水壶)
    const kettle = new THREE.Group();
    kettle.position.set(0.26, 0.76, 0.04);
    const kBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.36, 14),
      createToonMaterial({ color: 0xedece4, warmRim: 0.25 })
    );
    kBody.position.y = 0.18;
    const kTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.06, 14),
      createToonMaterial({ color: 0x455a63 })
    );
    kTop.position.y = 0.39;
    const kSpout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.03, 0.16, 8),
      createToonMaterial({ color: 0xd9e1e3 })
    );
    kSpout.position.set(0.15, 0.28, 0);
    kSpout.rotation.z = -0.58;
    const kHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.02, 7, 12, Math.PI),
      createToonMaterial({ color: 0x35464e })
    );
    kHandle.rotation.z = -Math.PI / 2;
    kHandle.position.set(-0.14, 0.21, 0);
    kettle.add(kBody, kTop, kSpout, kHandle);
    cornerStand.add(kettle);

    // Potted Pothos Plant with cascading heart-shaped leaves (一盆绿萝)
    const pothos = new THREE.Group();
    pothos.position.set(-0.28, 0.76, 0.06);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.12, 0.26, 14),
      createToonMaterial({ color: 0xc27655, warmRim: 0.16 })
    );
    pot.position.y = 0.13;
    pothos.add(pot);

    const matLeaf1 = createToonMaterial({ color: 0x4da368, side: THREE.DoubleSide, warmRim: 0.25 });
    const matLeaf2 = createToonMaterial({ color: 0x70bd79, side: THREE.DoubleSide, warmRim: 0.25 });
    const leafGeom = new THREE.SphereGeometry(0.085, 8, 6);
    leafGeom.scale(1.1, 0.28, 1.35);

    // Crown leaves + trailing vines cascading over the edge of the stand
    for (let l = 0; l < 18; l++) {
      const ang = (l / 18) * Math.PI * 2;
      const r = 0.05 + (l % 3) * 0.065;
      const lf = new THREE.Mesh(leafGeom, l % 2 === 0 ? matLeaf1 : matLeaf2);
      lf.position.set(Math.cos(ang) * r, 0.27 + (l % 4) * 0.035, Math.sin(ang) * r);
      lf.rotation.set(0.3, -ang, 0.2);
      pothos.add(lf);
    }
    for (let v = 0; v < 7; v++) {
      const lf = new THREE.Mesh(leafGeom, v % 2 === 0 ? matLeaf2 : matLeaf1);
      lf.position.set(0.08 + (v % 2) * 0.07, 0.22 - v * 0.08, 0.16 + Math.sin(v) * 0.04);
      lf.rotation.set(0.85, 0.2 * v, 0.15);
      pothos.add(lf);
    }
    cornerStand.add(pothos);
    wr.add(cornerStand);

    root.add(wr);
  }

  scene.add(root);
  return { root };
}
