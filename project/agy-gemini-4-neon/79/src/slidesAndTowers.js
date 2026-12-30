import * as THREE from 'three';
import { PALETTE, clamp, lerp, snap } from './palette.js';
import { VoxelBatcher, VoxelSlideBuilder, MAT } from './voxelEngine.js';
import { createAnimeVoxelMaterial, createWaterMaterial, createRideBadgeTexture } from './materials.js';
import { getMountainHeight } from './terrainAndPools.js';
import { createSignMesh } from './zonesFrontMid.js';

/**
 * Helper: build a clean stepped-voxel support tower (open lattice frame, spiral staircase,
 * cantilevered shaded launch platforms, and a side tube conveyor belt).
 */
function buildSlideTower(batch, group, spec) {
  const {
    cx, baseY, cz, topY, halfW,
    accentColor, secondaryColor,
    decks, // array of { y, label }
    conveyorDir, // [dx, dz] unit direction for rear/flank conveyor
  } = spec;

  const h = topY - baseY;
  // 4 stout corner white columns grounded 2m into mountain so zero floating gaps!
  for (const sx of [-halfW, halfW]) {
    for (const sz of [-halfW, halfW]) {
      batch.addBox(cx + sx - 0.5, baseY - 2.0, cz + sz - 0.5, cx + sx + 0.5, topY, cz + sz + 0.5, PALETTE.whitePure, { mat: MAT.PAINT });
    }
  }

  // Horizontal ring beams & diagonal cross-bracing every 5.5m (open architectural look!)
  const floors = Math.max(2, Math.floor(h / 5.5));
  for (let i = 0; i <= floors; i++) {
    const fy = snap(baseY + (i / floors) * h, 0.25);
    const col = i % 2 === 0 ? accentColor : PALETTE.whiteWarm;
    batch.addBox(cx - halfW, fy - 0.25, cz - halfW, cx + halfW, fy + 0.25, cz - halfW + 0.5, col, { mat: MAT.PAINT });
    batch.addBox(cx - halfW, fy - 0.25, cz + halfW - 0.5, cx + halfW, fy + 0.25, cz + halfW, col, { mat: MAT.PAINT });
    batch.addBox(cx - halfW, fy - 0.25, cz - halfW, cx - halfW + 0.5, fy + 0.25, cz + halfW, col, { mat: MAT.PAINT });
    batch.addBox(cx + halfW - 0.5, fy - 0.25, cz - halfW, cx + halfW, fy + 0.25, cz + halfW, col, { mat: MAT.PAINT });

    if (i < floors) {
      const nextY = snap(baseY + ((i + 1) / floors) * h, 0.25);
      // Stepped voxel X-braces on back and sides
      batch.addSteppedBeam([cx - halfW, fy, cz - halfW], [cx + halfW, nextY, cz - halfW], 0.25, accentColor, { mat: MAT.PAINT });
      batch.addSteppedBeam([cx + halfW, fy, cz - halfW], [cx - halfW, nextY, cz - halfW], 0.25, PALETTE.whitePure, { mat: MAT.PAINT });
    }
  }

  // Central Spiral Voxel Staircase climbing all the way from baseY to topY!
  batch.addSteppedCylinder(cx, baseY - 1.0, topY, cz, 0.85, accentColor, { mat: MAT.METAL });
  const stairSteps = Math.floor(h / 0.5);
  const stairR = halfW * 0.68;
  for (let s = 0; s < stairSteps; s++) {
    const sy = baseY + s * 0.5;
    const ang = s * 0.34;
    const sx = cx + Math.cos(ang) * stairR;
    const sz = cz + Math.sin(ang) * stairR;
    batch.addCenteredBox(sx, sy, sz, 1.75, 0.25, 1.25, s % 4 === 0 ? PALETTE.skyPale : PALETTE.whitePure, { mat: MAT.TILE });
  }

  // Launch Platforms with Safety Railings & Shaded Canopies
  for (let dIdx = 0; dIdx < decks.length; dIdx++) {
    const dk = decks[dIdx];
    const pad = halfW + 1.5;
    batch.addBox(cx - pad, dk.y - 0.5, cz - pad, cx + pad, dk.y, cz + pad, PALETTE.whiteWarm, { mat: MAT.TILE });
    // Colored fascia trim
    batch.addBox(cx - pad - 0.25, dk.y - 0.5, cz - pad - 0.25, cx + pad + 0.25, dk.y - 0.125, cz + pad + 0.25, dIdx % 2 === 0 ? accentColor : secondaryColor, { mat: MAT.PAINT, skipTop: true });
    // Safety railings around deck perimeter
    batch.addBox(cx - pad, dk.y + 0.875, cz - pad, cx + pad, dk.y + 1.125, cz - pad + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
    batch.addBox(cx - pad, dk.y + 0.875, cz + pad - 0.25, cx + pad, dk.y + 1.125, cz + pad, PALETTE.whitePure, { mat: MAT.METAL });
    batch.addBox(cx - pad, dk.y + 0.875, cz - pad, cx - pad + 0.25, dk.y + 1.125, cz + pad, PALETTE.whitePure, { mat: MAT.METAL });
    batch.addBox(cx + pad - 0.25, dk.y + 0.875, cz - pad, cx + pad, dk.y + 1.125, cz + pad, PALETTE.whitePure, { mat: MAT.METAL });

    // Top deck gets a grand stepped shade canopy!
    if (dIdx === decks.length - 1) {
      const canY = dk.y + 3.75;
      for (const sx of [-pad + 0.5, pad - 0.5]) {
        for (const sz of [-pad + 0.5, pad - 0.5]) {
          batch.addBox(cx + sx - 0.25, dk.y, cz + sz - 0.25, cx + sx + 0.25, canY, cz + sz + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
        }
      }
      batch.addBox(cx - pad - 0.75, canY, cz - pad - 0.75, cx + pad + 0.75, canY + 0.5, cz + pad + 0.75, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addBox(cx - pad, canY + 0.5, cz - pad, cx + pad, canY + 1.125, cz + pad, accentColor, { mat: MAT.PAINT });
      batch.addBox(cx - pad * 0.6, canY + 1.125, cz - pad * 0.6, cx + pad * 0.6, canY + 1.625, cz + pad * 0.6, secondaryColor, { mat: MAT.PAINT });
    }
  }

  // Tube Conveyor Belt climbing diagonally up the side/rear of the tower (§17.1)!
  const cBot = new THREE.Vector3(cx + conveyorDir[0] * (halfW + 10.5), Math.max(0.5, baseY - 2.0), cz + conveyorDir[1] * (halfW + 10.5));
  const cTop = new THREE.Vector3(cx + conveyorDir[0] * (halfW + 1.25), decks[decks.length - 1].y - 0.5, cz + conveyorDir[1] * (halfW + 1.25));
  batch.addSteppedBeam([cBot.x, cBot.y, cBot.z], [cTop.x, cTop.y, cTop.z], 0.65, PALETTE.skyDeep, { mat: MAT.METAL });
  batch.addSteppedBeam([cBot.x, cBot.y - 0.6, cBot.z], [cTop.x, cTop.y - 0.6, cTop.z], 0.45, PALETTE.whiteWarm, { mat: MAT.PAINT });
  // Vertical mid-support under conveyor
  const cMid = cBot.clone().lerp(cTop, 0.5);
  batch.addBox(cMid.x - 0.375, 0.0, cMid.z - 0.375, cMid.x + 0.375, cMid.y, cMid.z + 0.375, PALETTE.whitePure, { mat: MAT.METAL });

  return { conveyorStart: cBot, conveyorEnd: cTop };
}

/**
 * Helper: add crisp vertical support columns under a slide curve down to mountain/ground.
 */
function addSlideSupports(batch, curve, count, color = PALETTE.whitePure, skipRange = null) {
  for (let i = 1; i < count; i++) {
    const u = i / count;
    if (skipRange && u >= skipRange[0] && u <= skipRange[1]) continue;
    const p = curve.getPoint(u);
    const groundY = Math.max(0, getMountainHeight(p.x, p.z) - 0.5);
    if (p.y - groundY < 1.5) continue;
    // Avoid blocking Lazy River channel center (z near -42)
    if (Math.abs(p.z - (-42)) < 5.5 && Math.abs(p.x) < 126) continue;
    const colTop = p.y - 1.05;
    batch.addBox(p.x - 0.375, groundY, p.z - 0.375, p.x + 0.375, colTop, p.z + 0.375, color, { mat: MAT.METAL });
    // Small base collar footing
    batch.addBox(p.x - 0.625, groundY, p.z - 0.625, p.x + 0.625, groundY + 0.5, p.z + 0.625, PALETTE.skyLight, { mat: MAT.PAINT });
  }
}

/**
 * Builds ALL 3 Slide Towers, ALL 13 Stepped-Voxel Water Slides (opaque + translucent glass + neon blackhole),
 * internal flowing water ribbons, support columns, launch capsule + trapdoor + countdown lights,
 * Rainbow Racer finish ranking gantry, Water Coaster uphill blaster nozzles, and Clear Sky Tower windsock!
 */
export function buildSlidesAndTowers(scene, voxelMat) {
  const group = new THREE.Group();
  group.name = 'SlidesAndTowers';
  scene.add(group);

  const supportBatch = new VoxelBatcher(0.25);
  const slideBuilder = new VoxelSlideBuilder(0.5);

  const slideData = {
    conveyors: [],
    trajectories: {},
    rainbowLanes: [],
    rainbowLights: [],
    dropCountdownLights: [],
    dropTrapdoor: null,
    windsockSegments: [],
    coasterJetPositions: [],
    splashExits: [],
    waterfallCurtainPos: new THREE.Vector3(76, 12.0, -68),
  };

  // =========================================================================
  // 1. THE THREE ICONIC SLIDE TOWERS (45m > 32m > 25m height hierarchy!)
  // =========================================================================

  // --- TOWER 1: CLEAR SKY TOWER (晴空塔, Center Summit (0, 15, -84), 45m landmark!) ---
  const skyConv = buildSlideTower(supportBatch, group, {
    cx: 0, baseY: 15.0, cz: -84, topY: 44.0, halfW: 4.5,
    accentColor: PALETTE.skyBlue,
    secondaryColor: PALETTE.lemon,
    decks: [
      { y: 26.0, label: 'Lower' },
      { y: 34.0, label: 'Middle' },
      { y: 41.5, label: 'Top' },
    ],
    conveyorDir: [-0.65, -0.76],
  });
  slideData.conveyors.push(skyConv);

  // Iconic Clear Sky Giant Ring Landmark crowning Clear Sky Tower (y = 46..51.5m!)
  supportBatch.addBox(-0.625, 45.0, -84.625, 0.625, 47.0, -83.375, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addSteppedRing(0, 49.5, -84, 4.0, 2.75, 0.875, PALETTE.whitePure, 'xy', { mat: MAT.PAINT });
  supportBatch.addSteppedRing(0, 49.5, -84, 2.75, 2.0, 0.625, PALETTE.skyBlue, 'xy', { mat: MAT.PAINT });
  supportBatch.addCenteredBox(1.0, 50.25, -84, 1.5, 1.5, 0.875, PALETTE.lemon, { mat: MAT.PAINT });

  // Windsock Mast & Animated Striped Windsock atop Clear Sky Tower (+X side, §7.1)!
  supportBatch.addBox(4.75, 45.0, -84.25, 5.25, 51.5, -83.75, PALETTE.whitePure, { mat: MAT.METAL });
  const wsGeo = new THREE.BoxGeometry(0.65, 0.55, 0.55);
  const wsCols = [PALETTE.sakura, PALETTE.whitePure, PALETTE.skyBlue, PALETTE.whitePure, PALETTE.lemon];
  for (let i = 0; i < 5; i++) {
    const wm = new THREE.Mesh(wsGeo, new THREE.MeshLambertMaterial({ color: wsCols[i] }));
    wm.position.set(5.6 + i * 0.62, 51.0, -84.0);
    wm.scale.set(1.0, 1.0 - i * 0.11, 1.0 - i * 0.11);
    group.add(wm);
    slideData.windsockSegments.push({ mesh: wm, index: i, anchor: new THREE.Vector3(5.25, 51.0, -84.0) });
  }

  // --- TOWER 2: EXTREME SLIDE TOWER (West Wing (-92, 10, -86), 32m!) ---
  const extConv = buildSlideTower(supportBatch, group, {
    cx: -92, baseY: 10.0, cz: -86, topY: 32.0, halfW: 3.75,
    accentColor: PALETTE.sakura,
    secondaryColor: PALETTE.lemon,
    decks: [
      { y: 24.0, label: 'Mid' },
      { y: 29.5, label: 'Top' },
    ],
    conveyorDir: [-0.7, -0.71],
  });
  slideData.conveyors.push(extConv);

  // --- TOWER 3: FAMILY SLIDE TOWER (East Wing (+92, 8, -86), 25m!) ---
  const famConv = buildSlideTower(supportBatch, group, {
    cx: 92, baseY: 8.0, cz: -86, topY: 25.0, halfW: 3.75,
    accentColor: PALETTE.mint,
    secondaryColor: PALETTE.skyLight,
    decks: [
      { y: 18.5, label: 'Lower' },
      { y: 23.0, label: 'Top' },
    ],
    conveyorDir: [0.7, -0.71],
  });
  slideData.conveyors.push(famConv);

  // =========================================================================
  // 2. CENTRAL CLEAR SKY TOWER SLIDES (S01 – S05, §7.1)
  // =========================================================================

  // --- S01: VERTICAL SPEED DROP + TRANSPARENT LAUNCH CAPSULE & TRAPDOOR ---
  const s01Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.2, 41.8, -79.2),
    new THREE.Vector3(-3.2, 34.0, -77.8),
    new THREE.Vector3(-3.2, 20.0, -75.0),
    new THREE.Vector3(-3.2, 8.5, -71.5),
    new THREE.Vector3(-3.2, 2.6, -66.5),
    new THREE.Vector3(-3.2, 1.1, -60.5),
    new THREE.Vector3(-3.2, 0.6, -53.2),
  ], false, 'centripetal', 0.25);

  slideBuilder.addSlide({
    curve: s01Curve,
    radius: 0.92,
    colorPrimary: PALETTE.skyBlue,
    colorStripe: PALETTE.whitePure,
    stripeInterval: 3.2,
    modeAt: (u) => (u < 0.16 ? 'translucent' : (u < 0.52 ? 'closed' : 'open')),
    openAngle: 1.75,
  });
  addSlideSupports(supportBatch, s01Curve, 6);
  slideData.trajectories.verticalDrop = { curve: s01Curve };
  slideData.splashExits.push({ pos: new THREE.Vector3(-3.2, 0.2, -53.2), dir: new THREE.Vector3(0, 0.35, 1), rate: 1.2 });

  // Transparent Launch Capsule + Moving Trapdoor + 3 Countdown Lights at (-3.2, 42.5, -79.2)!
  const capMat = createAnimeVoxelMaterial({ transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const capGeo = new THREE.BoxGeometry(2.0, 3.2, 2.0);
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set(-3.2, 43.2, -79.2);
  group.add(capMesh);
  // Capsule frame top cap & animated trapdoor
  supportBatch.addBox(-4.35, 44.75, -80.35, -2.05, 45.25, -78.05, PALETTE.skyBlue, { mat: MAT.METAL });
  const trapdoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.2, 1.75),
    new THREE.MeshLambertMaterial({ color: PALETTE.lemon })
  );
  trapdoorMesh.position.set(-3.2, 41.65, -79.2);
  group.add(trapdoorMesh);
  slideData.dropTrapdoor = trapdoorMesh;
  // 3 Countdown Lights (Red, Amber, Green) mounted right on top front of launch capsule!
  const dlGeo = new THREE.BoxGeometry(0.55, 0.55, 0.35);
  for (let i = 0; i < 3; i++) {
    const dMat = new THREE.MeshBasicMaterial({ color: 0x334455 });
    const dm = new THREE.Mesh(dlGeo, dMat);
    dm.position.set(-4.0 + i * 0.8, 45.55, -78.1);
    group.add(dm);
    slideData.dropCountdownLights.push(dMat);
  }

  // --- S02: AQUALOOP (360° FULL VERTICAL TRANSPARENT LOOP!) ---
  const loopPts = [
    new THREE.Vector3(3.5, 41.6, -79.4),
    new THREE.Vector3(6.5, 32.5, -76.5),
    new THREE.Vector3(9.5, 20.0, -72.8),
    new THREE.Vector3(11.5, 11.2, -69.5),
    // Entry to bottom of 360° inclined vertical loop (center x=14.5, y=17.5, z=-66, r=6.6m)
  ];
  const loopCenter = new THREE.Vector3(14.5, 17.5, -65.5);
  const loopR = 6.6;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const ang = -Math.PI * 0.5 + t * Math.PI * 2.0; // starts bottom (-PI/2), goes forward (+Z), up (+Y), back (-Z), down to bottom!
    const lx = loopCenter.x - 2.4 + t * 4.8; // lateral progression separates entry & exit cleanly!
    const ly = loopCenter.y + Math.sin(ang) * loopR;
    const lz = loopCenter.z + Math.cos(ang) * loopR;
    loopPts.push(new THREE.Vector3(lx, ly, lz));
  }
  loopPts.push(
    new THREE.Vector3(18.0, 9.2, -62.5),
    new THREE.Vector3(19.2, 4.2, -59.0),
    new THREE.Vector3(19.8, 1.0, -55.5),
    new THREE.Vector3(20.0, 0.5, -52.8)
  );
  const s02Curve = new THREE.CatmullRomCurve3(loopPts, false, 'centripetal', 0.35);
  slideBuilder.addSlide({
    curve: s02Curve,
    radius: 0.94,
    colorPrimary: PALETTE.sakura,
    colorStripe: PALETTE.whitePure,
    stripeInterval: 3.5,
    modeAt: (u) => (u >= 0.24 && u <= 0.78 ? 'translucent' : (u > 0.88 ? 'open' : 'closed')),
    verticalLoop: true,
    sampleStep: 0.18,
  });
  addSlideSupports(supportBatch, s02Curve, 9, PALETTE.whitePure, [0.30, 0.72]);
  // Dedicated support tower cradling the AquaLoop base
  supportBatch.addBox(12.25, 0.0, -66.0, 13.0, 10.25, -65.25, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addBox(16.25, 0.0, -66.0, 17.0, 10.25, -65.25, PALETTE.whitePure, { mat: MAT.METAL });
  slideData.trajectories.aquaLoop = { curve: s02Curve };
  slideData.splashExits.push({ pos: new THREE.Vector3(20.0, 0.2, -52.8), dir: new THREE.Vector3(0, 0.3, 1), rate: 1.0 });

  // --- S03 & S04: DOUBLE HELIX INTERTWINED TUBES (Sky Blue & Lemon Yellow with translucent window rings!) ---
  const helixCenterX = -25.5;
  const helixCenterZ = -73.0;
  function buildHelixCurve(phaseOffset, exitX) {
    const pts = [new THREE.Vector3(-4.5, 34.0, -82.5 + (phaseOffset > 0 ? -1.5 : 0.5))];
    pts.push(new THREE.Vector3(-14.5, 32.5, -79.5));
    const revs = 2.15;
    const totalPts = 36;
    for (let i = 0; i <= totalPts; i++) {
      const t = i / totalPts;
      const ang = phaseOffset + t * Math.PI * 2 * revs;
      const r = 5.4 - t * 0.4;
      const hx = helixCenterX + Math.cos(ang) * r;
      const hz = helixCenterZ + Math.sin(ang) * r;
      const hy = lerp(30.5, 3.2, t);
      pts.push(new THREE.Vector3(hx, hy, hz));
    }
    pts.push(new THREE.Vector3(exitX, 1.4, -60.5));
    pts.push(new THREE.Vector3(exitX, 0.5, -53.2));
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
  }
  const s03BlueCurve = buildHelixCurve(0, -29.5);
  const s04YellowCurve = buildHelixCurve(Math.PI, -22.0);

  slideBuilder.addSlide({
    curve: s03BlueCurve,
    radius: 0.90,
    colorPrimary: PALETTE.skyBlue,
    colorStripe: PALETTE.skyLight,
    modeAt: (u) => (u > 0.90 ? 'open' : 'windowed'),
    sampleStep: 0.20,
  });
  slideBuilder.addSlide({
    curve: s04YellowCurve,
    radius: 0.90,
    colorPrimary: PALETTE.lemon,
    colorStripe: PALETTE.lemonLight,
    modeAt: (u) => (u > 0.90 ? 'open' : 'windowed'),
    sampleStep: 0.20,
  });
  // Central support mast inside the Double Helix!
  supportBatch.addSteppedCylinder(helixCenterX, 0.0, 31.5, helixCenterZ, 0.85, PALETTE.whitePure, { mat: MAT.METAL });
  for (let hy = 6; hy <= 28; hy += 5.5) {
    supportBatch.addBox(helixCenterX - 5.2, hy, helixCenterZ - 0.35, helixCenterX + 5.2, hy + 0.5, helixCenterZ + 0.35, PALETTE.whiteWarm, { mat: MAT.METAL });
    supportBatch.addBox(helixCenterX - 0.35, hy, helixCenterZ - 5.2, helixCenterX + 0.35, hy + 0.5, helixCenterZ + 5.2, PALETTE.whiteWarm, { mat: MAT.METAL });
  }
  slideData.trajectories.helixBlue = { curve: s03BlueCurve };
  slideData.trajectories.helixYellow = { curve: s04YellowCurve };
  slideData.splashExits.push({ pos: new THREE.Vector3(-29.5, 0.2, -53.2), dir: new THREE.Vector3(0, 0.3, 1), rate: 0.9 });
  slideData.splashExits.push({ pos: new THREE.Vector3(-22.0, 0.2, -53.2), dir: new THREE.Vector3(0, 0.3, 1), rate: 0.9 });

  // --- S05: 6-LANE RAINBOW MAT RACER WITH CAMEL-BACK WAVES & FINISH RANKING LIGHTS ---
  const rainbowCols = [
    PALETTE.sakuraDeep,
    PALETTE.coralOrange,
    PALETTE.lemon,
    PALETTE.mint,
    PALETTE.skyBlue,
    PALETTE.lavender,
  ];
  // Overhead start deck bridge connecting Clear Sky Tower middle deck (x=+4.5, y=34) to Rainbow Racer start deck (x=37, y=28.5, z=-84)
  supportBatch.addBox(4.5, 29.0, -85.5, 28.0, 30.0, -82.5, PALETTE.whiteWarm, { mat: MAT.TILE });
  supportBatch.addBox(27.5, 27.5, -86.0, 46.5, 28.5, -81.5, PALETTE.whitePure, { mat: MAT.TILE });
  supportBatch.addBox(27.5, 0.0, -85.75, 28.5, 28.0, -84.75, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addBox(45.5, 0.0, -85.75, 46.5, 28.0, -84.75, PALETTE.whitePure, { mat: MAT.METAL });
  // Colorful start shade canopy above the 6 lanes!
  supportBatch.addBox(27.25, 31.5, -86.25, 46.75, 32.25, -81.25, PALETTE.skyBlue, { mat: MAT.PAINT });
  for (const sx of [27.75, 37.0, 46.25]) {
    supportBatch.addBox(sx - 0.25, 28.5, -85.5, sx + 0.25, 31.75, -85.0, PALETTE.whitePure, { mat: MAT.METAL });
    supportBatch.addBox(sx - 0.25, 28.5, -82.0, sx + 0.25, 31.75, -81.5, PALETTE.whitePure, { mat: MAT.METAL });
  }

  for (let lane = 0; lane < 6; lane++) {
    const lx = 29.5 + lane * 3.0;
    const pts = [];
    const segs = 20;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const lz = lerp(-82.5, -51.8, t);
      // Steep drop with 3 thrilling undulating camel-back humps!
      const baseSlope = lerp(28.0, 0.6, Math.pow(t, 0.88));
      const hump = (t > 0.14 && t < 0.82) ? Math.sin((t - 0.14) / 0.68 * Math.PI * 5.0) * 1.15 : 0;
      pts.push(new THREE.Vector3(lx, Math.max(0.55, baseSlope + hump), lz));
    }
    const rCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.25);
    slideBuilder.addSlide({
      curve: rCurve,
      radius: 0.85,
      colorPrimary: rainbowCols[lane],
      colorStripe: PALETTE.whitePure,
      modeAt: () => 'open',
      openAngle: 1.45,
      sampleStep: 0.22,
      waterWidth: 0.62,
    });
    slideData.rainbowLanes.push({ curve: rCurve, color: rainbowCols[lane], laneX: lx });
    slideData.splashExits.push({ pos: new THREE.Vector3(lx, 0.2, -51.8), dir: new THREE.Vector3(0, 0.35, 1), rate: 0.7 });
  }
  // Rainbow Finish Gantry Arch with 6 Illuminated Ranking Lights (名次灯, z = -53.2)!
  supportBatch.addBox(27.0, 0.0, -53.5, 28.0, 6.25, -52.5, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addBox(46.0, 0.0, -53.5, 47.0, 6.25, -52.5, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addBox(26.75, 5.5, -53.75, 47.25, 6.75, -52.25, PALETTE.skyBlue, { mat: MAT.PAINT });
  const rkGeo = new THREE.BoxGeometry(1.4, 0.9, 0.4);
  for (let lane = 0; lane < 6; lane++) {
    const rMat = new THREE.MeshBasicMaterial({ color: 0x334d66 });
    const rm = new THREE.Mesh(rkGeo, rMat);
    rm.position.set(29.5 + lane * 3.0, 6.1, -52.1);
    group.add(rm);
    slideData.rainbowLights.push({ mat: rMat, activeColor: rainbowCols[lane] });
  }

  // =========================================================================
  // 3. EXTREME SLIDE ZONE (Back-Left, S06 – S09, §7.2)
  // =========================================================================

  // --- S06: GIANT TORNADO FUNNEL (巨型漏斗, Lemon Yellow & White bands!) ---
  const funnelEntryPt = new THREE.Vector3(-106.5, 16.5, -72.5);
  const funnelAxis = new THREE.Vector3(-0.34, -0.26, 0.90).normalize();
  const funnelLength = 19.0;
  const s06EntryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-95.5, 29.5, -83.5),
    new THREE.Vector3(-102.0, 26.5, -80.5),
    new THREE.Vector3(-105.0, 21.5, -76.5),
    funnelEntryPt,
  ]);
  slideBuilder.addSlide({
    curve: s06EntryCurve,
    radius: 1.05,
    colorPrimary: PALETTE.skyBlue,
    colorStripe: PALETTE.whitePure,
    modeAt: () => 'closed',
  });
  slideBuilder.addTornadoFunnel(funnelEntryPt, funnelAxis, funnelLength, 1.9, 7.6, PALETTE.lemon, PALETTE.whitePure);
  // Support legs under Tornado Funnel mouth & throat
  const fMouthCenter = funnelEntryPt.clone().addScaledVector(funnelAxis, funnelLength * 0.78);
  supportBatch.addBox(fMouthCenter.x - 6.0, 0.0, fMouthCenter.z - 0.5, fMouthCenter.x - 5.0, fMouthCenter.y - 2.0, fMouthCenter.z + 0.5, PALETTE.whitePure, { mat: MAT.METAL });
  supportBatch.addBox(fMouthCenter.x + 5.0, 0.0, fMouthCenter.z - 0.5, fMouthCenter.x + 6.0, fMouthCenter.y - 2.0, fMouthCenter.z + 0.5, PALETTE.whitePure, { mat: MAT.METAL });
  // Catch exit chute from funnel mouth bottom into splash pool (-116, 0.5, -53)
  const fExitStart = funnelEntryPt.clone().addScaledVector(funnelAxis, funnelLength).add(new THREE.Vector3(0, -6.4, 0));
  const s06ExitCurve = new THREE.CatmullRomCurve3([
    fExitStart,
    fExitStart.clone().add(new THREE.Vector3(-1.5, -2.5, 2.2)),
    new THREE.Vector3(-115.5, 0.6, -53.2),
  ]);
  slideBuilder.addSlide({
    curve: s06ExitCurve,
    radius: 1.15,
    colorPrimary: PALETTE.lemon,
    colorStripe: PALETTE.skyBlue,
    modeAt: () => 'open',
  });
  slideData.trajectories.tornadoFunnel = {
    entryCurve: s06EntryCurve,
    exitCurve: s06ExitCurve,
    funnelOrigin: funnelEntryPt,
    funnelAxis,
    funnelLength,
    rSmall: 1.9,
    rLarge: 7.4,
  };
  slideData.splashExits.push({ pos: new THREE.Vector3(-115.5, 0.2, -53.2), dir: new THREE.Vector3(-0.3, 0.3, 0.9), rate: 1.1 });

  // --- S07: GIANT SPACE BOWL (巨碗, Mint Green & White radial stripes!) ---
  const bowlCenter = new THREE.Vector3(-68.0, 10.5, -66.0);
  const bowlOuterR = 7.6;
  const bowlHoleR = 1.65;
  const bowlH = 4.5;
  slideBuilder.addSpaceBowl(bowlCenter.x, bowlCenter.y, bowlCenter.z, bowlOuterR, bowlHoleR, bowlH, PALETTE.mint, PALETTE.whitePure);
  // 4 stout voxel legs holding Space Bowl directly above deep splash pool
  for (const ang of [0.4, 2.0, 3.6, 5.2]) {
    const sx = bowlCenter.x + Math.cos(ang) * 5.8;
    const sz = bowlCenter.z + Math.sin(ang) * 5.8;
    supportBatch.addBox(sx - 0.45, 0.0, sz - 0.45, sx + 0.45, bowlCenter.y + 2.5, sz + 0.45, PALETTE.whitePure, { mat: MAT.METAL });
  }
  const s07EntryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-88.5, 29.0, -83.0),
    new THREE.Vector3(-80.0, 24.5, -80.0),
    new THREE.Vector3(-72.0, 19.2, -76.5),
    new THREE.Vector3(bowlCenter.x - 1.5, bowlCenter.y + bowlH + 0.6, bowlCenter.z - bowlOuterR + 0.5),
  ]);
  slideBuilder.addSlide({
    curve: s07EntryCurve,
    radius: 0.95,
    colorPrimary: PALETTE.mint,
    colorStripe: PALETTE.whitePure,
    modeAt: (u) => (u > 0.35 ? 'translucent' : 'closed'),
  });
  addSlideSupports(supportBatch, s07EntryCurve, 4);
  slideData.trajectories.spaceBowl = {
    entryCurve: s07EntryCurve,
    center: bowlCenter,
    outerR: bowlOuterR - 0.65,
    holeR: bowlHoleR + 0.25,
    height: bowlH,
  };
  slideData.splashExits.push({ pos: new THREE.Vector3(bowlCenter.x, 0.1, bowlCenter.z), dir: new THREE.Vector3(0, 1, 0), rate: 1.3 });

  // --- S08: BOOMERANGO U-HALFPIPE SLIDE (U型滑板, Sakura Pink & Sky Blue!) ---
  const hpX = -90.0, hpBaseY = 3.25, hpZ = -60.0, hpW = 6.5, hpD = 15.0, hpWallH = 13.5;
  slideBuilder.addHalfPipeWall(hpX, hpBaseY, hpZ, hpW, hpD, hpWallH, PALETTE.sakura, PALETTE.skyLight);
  // Crisp structural steel support frame holding up the high curved Boomerango crest!
  for (const sx of [hpX - 3.0, hpX + 3.0]) {
    supportBatch.addBox(sx - 0.4, 0.0, hpZ + 6.5, sx + 0.4, hpBaseY + hpWallH - 0.5, hpZ + 7.3, PALETTE.whitePure, { mat: MAT.METAL });
    supportBatch.addBox(sx - 0.4, 0.0, hpZ + 1.5, sx + 0.4, hpBaseY + 4.0, hpZ + 2.3, PALETTE.whitePure, { mat: MAT.METAL });
  }
  const s08DropCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-90.0, 24.5, -82.0),
    new THREE.Vector3(-90.0, 18.5, -77.5),
    new THREE.Vector3(-90.0, 10.5, -72.5),
    new THREE.Vector3(-90.0, 4.8, -66.5),
  ]);
  slideBuilder.addSlide({
    curve: s08DropCurve,
    radius: 1.15,
    colorPrimary: PALETTE.sakura,
    colorStripe: PALETTE.whitePure,
    modeAt: (u) => (u < 0.35 ? 'closed' : 'open'),
  });
  addSlideSupports(supportBatch, s08DropCurve, 4);
  slideData.trajectories.halfPipe = {
    dropCurve: s08DropCurve,
    hpX, hpBaseY, hpZ, hpD, hpWallH,
  };
  slideData.splashExits.push({ pos: new THREE.Vector3(-90.0, 0.2, -55.0), dir: new THREE.Vector3(0, 0.4, 1), rate: 0.8 });

  // --- S09: BLACK HOLE ENCLOSED TUBE (Deep Indigo with glowing stars & rainbow neon rings!) ---
  const s09Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-96.0, 28.8, -87.5),
    new THREE.Vector3(-112.0, 24.5, -92.0),
    new THREE.Vector3(-129.0, 18.5, -88.0),
    new THREE.Vector3(-136.0, 12.2, -77.0),
    new THREE.Vector3(-134.0, 6.4, -65.5),
    new THREE.Vector3(-129.5, 1.8, -58.5),
    new THREE.Vector3(-128.5, 0.5, -53.5),
  ], false, 'centripetal', 0.35);
  slideBuilder.addSlide({
    curve: s09Curve,
    radius: 1.0,
    colorPrimary: PALETTE.blackHole,
    colorStripe: PALETTE.blackHoleRim,
    modeAt: (u) => (u > 0.90 ? 'open' : 'blackhole'),
    ringEmissiveColors: [0x46f5ff, 0xff7cc8, 0xffe64d, 0x57ffbf, 0xb88cff],
    sampleStep: 0.20,
  });
  addSlideSupports(supportBatch, s09Curve, 8);
  slideData.trajectories.blackHole = { curve: s09Curve };
  slideData.splashExits.push({ pos: new THREE.Vector3(-128.5, 0.2, -53.5), dir: new THREE.Vector3(0.1, 0.3, 0.95), rate: 0.9 });

  // =========================================================================
  // 4. FAMILY SLIDE ZONE & WATER COASTER (Back-Right & Mid-Right, S10 – S13, §7.3–7.4)
  // =========================================================================

  // --- S10: FAMILY 4-PERSON RAFT SLIDE (Wide open sky-blue & mint flume passing through waterfall!) ---
  const s10Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(89.5, 22.8, -82.5),
    new THREE.Vector3(80.5, 19.5, -80.0),
    new THREE.Vector3(73.0, 15.2, -75.0),
    new THREE.Vector3(76.5, 10.2, -68.0), // Passes right through the Waterfall Arch!
    new THREE.Vector3(85.0, 5.8, -64.5),
    new THREE.Vector3(81.0, 2.2, -59.5),
    new THREE.Vector3(77.0, 0.5, -53.5),
  ], false, 'centripetal', 0.35);
  slideBuilder.addSlide({
    curve: s10Curve,
    radius: 1.55, // Extra-wide for huge 4-person round family rafts!
    colorPrimary: PALETTE.skyBlue,
    colorStripe: PALETTE.mint,
    stripeInterval: 4.0,
    modeAt: () => 'open',
    openAngle: 1.65,
    bankAt: (u) => Math.sin(u * Math.PI * 3.0) * 0.28,
    waterWidth: 1.15,
  });
  addSlideSupports(supportBatch, s10Curve, 7);
  // Rocky Waterfall Arch straddling the Family Raft Slide at (76.5, 10.2, -68.0)!
  supportBatch.addBox(72.5, 4.0, -69.5, 74.5, 14.5, -66.5, PALETTE.rockMid, { mat: MAT.ROCK });
  supportBatch.addBox(78.5, 4.0, -69.5, 80.5, 14.5, -66.5, PALETTE.rockMid, { mat: MAT.ROCK });
  supportBatch.addBox(72.5, 13.5, -69.5, 80.5, 15.25, -66.5, PALETTE.rockWet, { mat: MAT.ROCK });
  supportBatch.addBox(73.0, 15.25, -69.0, 80.0, 15.75, -67.0, PALETTE.grassBright, { mat: MAT.FOLIAGE });
  slideData.trajectories.familyRaft = { curve: s10Curve };
  slideData.splashExits.push({ pos: new THREE.Vector3(77.0, 0.2, -53.5), dir: new THREE.Vector3(-0.3, 0.35, 0.9), rate: 1.3 });

  // --- S11: PARENT-CHILD TWIN WINDING TUBES (Lavender & Peachy Sakura with window rings!) ---
  const s11ACurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(87.5, 18.8, -83.0),
    new THREE.Vector3(76.0, 15.8, -83.5),
    new THREE.Vector3(64.0, 11.5, -80.0),
    new THREE.Vector3(57.5, 6.8, -71.5),
    new THREE.Vector3(61.5, 2.8, -62.5),
    new THREE.Vector3(58.5, 0.5, -53.8),
  ]);
  const s11BCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(88.5, 18.8, -81.5),
    new THREE.Vector3(78.0, 15.5, -79.0),
    new THREE.Vector3(67.5, 11.0, -75.0),
    new THREE.Vector3(61.5, 6.4, -67.0),
    new THREE.Vector3(65.5, 2.4, -60.5),
    new THREE.Vector3(64.5, 0.5, -53.8),
  ]);
  slideBuilder.addSlide({ curve: s11ACurve, radius: 0.92, colorPrimary: PALETTE.lavender, colorStripe: PALETTE.whitePure, modeAt: (u) => (u > 0.85 ? 'open' : 'windowed') });
  slideBuilder.addSlide({ curve: s11BCurve, radius: 0.92, colorPrimary: PALETTE.sakuraLight, colorStripe: PALETTE.whitePure, modeAt: (u) => (u > 0.85 ? 'open' : 'windowed') });
  addSlideSupports(supportBatch, s11ACurve, 5);
  addSlideSupports(supportBatch, s11BCurve, 5);
  slideData.trajectories.familyTwinA = { curve: s11ACurve };
  slideData.trajectories.familyTwinB = { curve: s11BCurve };
  slideData.splashExits.push({ pos: new THREE.Vector3(58.5, 0.2, -53.8), dir: new THREE.Vector3(0, 0.3, 1), rate: 0.8 });
  slideData.splashExits.push({ pos: new THREE.Vector3(64.5, 0.2, -53.8), dir: new THREE.Vector3(0, 0.3, 1), rate: 0.8 });

  // --- S12: 3 SHORT WIDE MOUNTAIN WAVE SLIDES (Gentle family slope slides!) ---
  const shortCols = [PALETTE.mint, PALETTE.lemon, PALETTE.sakura];
  slideData.trajectories.shortWaves = [];
  for (let i = 0; i < 3; i++) {
    const sx = 94.0 + i * 5.0;
    const sc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 9.2, -72.0),
      new THREE.Vector3(sx, 6.2, -67.5),
      new THREE.Vector3(sx, 5.2, -63.5),
      new THREE.Vector3(sx, 2.6, -59.0),
      new THREE.Vector3(sx, 0.5, -53.8),
    ]);
    slideBuilder.addSlide({
      curve: sc,
      radius: 1.05,
      colorPrimary: shortCols[i],
      colorStripe: PALETTE.whitePure,
      modeAt: () => 'open',
      openAngle: 1.45,
    });
    slideData.trajectories.shortWaves.push({ curve: sc, color: shortCols[i] });
    slideData.splashExits.push({ pos: new THREE.Vector3(sx, 0.2, -53.8), dir: new THREE.Vector3(0, 0.3, 1), rate: 0.6 });
  }
  // Small launch walkway deck at top of short mountain wave slides
  supportBatch.addBox(91.5, 7.5, -75.0, 107.0, 9.25, -71.5, PALETTE.woodLight, { mat: MAT.WOOD });

  // --- S13: MASTER BLASTER WATER COASTER (Uphill water-jet climbs, flies over Lazy River to Mid-Right Splashdown!) ---
  const s13Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(96.0, 23.2, -83.5),   // Start on Family Slide Tower
    new THREE.Vector3(110.0, 19.5, -82.0),
    new THREE.Vector3(122.0, 11.5, -76.5),  // Valley 1 bottom
    new THREE.Vector3(129.0, 13.8, -67.5),  // UPHILL BLASTER #1!
    new THREE.Vector3(134.5, 16.5, -56.5),  // Crest 1 high on mountain wing
    new THREE.Vector3(135.5, 13.2, -42.0),  // Sweeps cleanly OVER East Lazy River!
    new THREE.Vector3(129.0, 6.5, -28.0),   // Plunge 2 valley!
    new THREE.Vector3(124.5, 9.2, -16.0),   // UPHILL BLASTER #2!
    new THREE.Vector3(120.0, 11.5, -4.5),   // Crest 2 overlooking Surf & Splashdown!
    new THREE.Vector3(112.0, 8.2, 4.5),     // Banked scenic turn
    new THREE.Vector3(98.0, 4.2, 2.5),
    new THREE.Vector3(92.0, 1.4, -6.5),
    new THREE.Vector3(92.0, 0.45, -19.5),   // Dramatic splashdown into Mid-Right Splashdown Pool!
  ], false, 'centripetal', 0.35);

  slideBuilder.addSlide({
    curve: s13Curve,
    radius: 1.12,
    colorPrimary: PALETTE.skyBlue,
    colorStripe: PALETTE.lemon,
    stripeInterval: 5.0,
    modeAt: () => 'open',
    openAngle: 1.65,
    bankAt: (u) => (u > 0.65 && u < 0.85 ? -0.35 : 0.0),
    waterWidth: 0.82,
  });
  addSlideSupports(supportBatch, s13Curve, 14, PALETTE.whitePure);

  // Record Uphill Water-Blaster Jet Nozzle locations along the two uphill segments (u in [0.22..0.38] and [0.54..0.67])!
  for (const [u0, u1] of [[0.22, 0.37], [0.54, 0.66]]) {
    for (let k = 0; k < 6; k++) {
      const u = lerp(u0, u1, k / 5);
      const pt = s13Curve.getPoint(u);
      const tan = s13Curve.getTangent(u).normalize();
      slideData.coasterJetPositions.push({ pos: pt.clone().add(new THREE.Vector3(0, -0.75, 0)), dir: tan });
      // Visual cyan nozzle bar mounted along coaster floor
      supportBatch.addCenteredBox(pt.x, pt.y - 0.85, pt.z, 0.8, 0.25, 0.8, PALETTE.waterShallow, { mat: MAT.METAL });
    }
  }
  slideData.trajectories.waterCoaster = { curve: s13Curve };
  slideData.splashExits.push({ pos: new THREE.Vector3(92.0, 0.2, -19.5), dir: new THREE.Vector3(0, 0.35, -1), rate: 1.3 });

  // =========================================================================
  // 5. UNIFIED PROJECT SIGNBOARDS FOR ALL SLIDE ZONES (§13)
  // =========================================================================
  const slideSigns = [
    { x: -10, y: 2.2, z: -50.5, code: 'S01', title: '垂直极速滑道', col: '#1ea7f5' },
    { x: 16, y: 2.2, z: -50.5, code: 'S02', title: '360° 透明回环', col: '#ff7da6' },
    { x: -34, y: 2.2, z: -50.5, code: 'S03', title: '双螺旋滑道', col: '#ffc626' },
    { x: 37, y: 2.2, z: -49.8, code: 'S05', title: '彩虹竞速滑道', col: '#a88bff' },
    { x: -110, y: 2.2, z: -50.5, code: 'S06', title: '巨型漏斗 · 大喇叭', col: '#ffc626' },
    { x: -72, y: 2.2, z: -50.5, code: 'S07', title: '巨碗旋涡 · U型滑板', col: '#3ce0ad' },
    { x: 80, y: 2.2, z: -50.5, code: 'S10', title: '家庭漂流筏滑道', col: '#26b4ff' },
    { x: 108, y: 2.2, z: -26.0, code: 'S13', title: '水上过山车', col: '#ff9a4d' },
  ];
  for (const ss of slideSigns) {
    supportBatch.addBox(ss.x - 0.15, 0.0, ss.z - 0.15, ss.x + 0.15, ss.y + 0.3, ss.z + 0.15, PALETTE.whitePure, { mat: MAT.METAL });
    const sm = createSignMesh(createRideBadgeTexture(ss.code, ss.title, ss.col), 4.2, 1.55);
    sm.position.set(ss.x, ss.y + 0.5, ss.z);
    group.add(sm);
  }

  // =========================================================================
  // 6. FINALIZE STATIC VOXEL GEOMETRIES FOR ALL TOWERS & SLIDES
  // =========================================================================
  const supportsMesh = new THREE.Mesh(supportBatch.buildGeometry(), voxelMat);
  supportsMesh.castShadow = true;
  supportsMesh.receiveShadow = true;
  group.add(supportsMesh);

  // Opaque fiberglass stepped-voxel slides (face-culled + 4-corner AO + 0.25m crisp voxel shader cells!)
  const opaqueSlideGeo = slideBuilder.opaqueGrid.buildGeometry(slideBuilder.translucentGrid, 0.25);
  const opaqueSlideMesh = new THREE.Mesh(opaqueSlideGeo, voxelMat);
  opaqueSlideMesh.castShadow = true;
  opaqueSlideMesh.receiveShadow = true;
  group.add(opaqueSlideMesh);

  // Translucent crystal-clear glass voxel tube segments (AquaLoop, Window rings, Speed drop capsule, Space Bowl entry)
  const translucentMat = createAnimeVoxelMaterial({
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const translucentSlideGeo = slideBuilder.translucentGrid.buildGeometry(slideBuilder.opaqueGrid, 0.25);
  const translucentSlideMesh = new THREE.Mesh(translucentSlideGeo, translucentMat);
  translucentSlideMesh.renderOrder = 4;
  group.add(translucentSlideMesh);

  // Glowing neon rings & star dots on the Black Hole tube
  const neonMat = createAnimeVoxelMaterial({ emissiveBoost: 0.92 });
  const neonSlideMesh = new THREE.Mesh(slideBuilder.emissiveGrid.buildGeometry(null, 0.25), neonMat);
  group.add(neonSlideMesh);

  // Flowing internal water ribbons inside every open & translucent slide!
  const slideWaterGeo = slideBuilder.buildWaterGeometry();
  const swCount = slideWaterGeo.attributes.position.count;
  slideWaterGeo.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(swCount).fill(0.18), 1));
  const slideWaterMesh = new THREE.Mesh(
    slideWaterGeo,
    createWaterMaterial(5, { shallowColor: 0x70f8ff, deepColor: 0x26bfff, opacity: 0.72 })
  );
  slideWaterMesh.renderOrder = 3;
  group.add(slideWaterMesh);

  return { group, slideData };
}
