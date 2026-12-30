import * as THREE from 'three';
import { PAL } from '../voxel/palette.js';
import { VoxelSpace } from '../voxel/VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from '../voxel/materials.js';
import {
  addVoxelPalmTree,
  addVoxelFoliageCluster,
  detRand,
} from '../voxel/prefabs.js';
import { createSlideWaterRibbon } from '../water/WaterSystem.js';
import { createSignboardMesh, stampSkylineRingEmblem } from './signage.js';
import { getMasterEvents, fract, clamp, smoothstep } from './events.js';
import { buildHeightfieldVoxelMesh } from './layout.js';

// Approximate mountain terrain height at (x, z) for support pillars and terrain generation
export function getSlideMountainY(x, z) {
  if (z > -64) return 0.0;
  const dCenter = Math.hypot((x - 0) / 48, (z + 96) / 30);
  const dLeft = Math.hypot((x + 94) / 42, (z + 90) / 28);
  const dRight = Math.hypot((x - 92) / 42, (z + 86) / 26);

  const hCenter = Math.max(0, 1.0 - dCenter * dCenter) * 14.5;
  const hLeft = Math.max(0, 1.0 - dLeft * dLeft) * 10.5;
  const hRight = Math.max(0, 1.0 - dRight * dRight) * 8.5;
  const raw = Math.max(hCenter, hLeft, hRight);
  return Math.round(raw * 2) * 0.5;
}

function addSlideSupports(vs, curve, count = 10, minClearHeight = 3.0) {
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    const groundY = Math.max(0, getSlideMountainY(p.x, p.z));
    if (p.y - groundY > minClearHeight) {
      const gx = Math.round(p.x * 4) * 0.25;
      const gz = Math.round(p.z * 4) * 0.25;
      vs.fillBox(gx - 0.375, groundY, gz - 0.375, gx + 0.375, p.y - 1.1, gz + 0.375, PAL.WHITE_WARM, false);
      vs.fillBox(gx - 0.625, groundY, gz - 0.625, gx + 0.625, groundY + 0.5, gz + 0.625, PAL.SKY_PALE, false);
    }
  }
}

export function buildBackZones(scene, materialSet, waterSystem, floatMeshes, palmCrownAnchors) {
  const vsFoliage = new VoxelSpace(0.25);
  const vsTowers = new VoxelSpace(0.25);
  const vsSlides = new VoxelSpace(0.25);
  const vsDetail = new VoxelSpace(0.125);
  const group = new THREE.Group();
  group.name = 'back-zones';
  scene.add(group);

  const registerPalm = (cx, y, cz, h, lx, lz, seed) => {
    const tip = addVoxelPalmTree(vsTowers, cx, y, cz, h, lx, lz, seed);
    palmCrownAnchors.push({ x: tip.topX, y: tip.topY, z: tip.topZ, seed, scale: 0.9 + (seed % 3) * 0.1 });
  };

  // =========================================================================
  // 1. MULTI-TIERED SLIDE MOUNTAIN TERRAIN & WATERFALLS (z in [-118, -64])
  // =========================================================================
  const x0 = -158, x1 = 158, z0 = -117, z1 = -64;
  const wN = Math.round((x1 - x0) / 0.5);
  const dN = Math.round((z1 - z0) / 0.5);
  const mGrid = new Float32Array(wN * dN);
  const mPals = new Uint16Array(wN * dN);
  for (let iz = 0; iz < dN; iz++) {
    const wz = z0 + iz * 0.5;
    for (let ix = 0; ix < wN; ix++) {
      const wx = x0 + ix * 0.5;
      const h = getSlideMountainY(wx, wz);
      mGrid[iz * wN + ix] = h;
      if (h > 0.25) {
        mPals[iz * wN + ix] = detRand(wx * 7 + wz * 13) > 0.65 ? PAL.GRASS_SUN : PAL.GRASS_MID;
      }
    }
  }
  for (let iz = 0; iz < dN; iz++) {
    for (let ix = 0; ix < wN; ix++) {
      const idx = iz * wN + ix;
      const h = mGrid[idx];
      if (h <= 0.25) continue;
      let minNb = h;
      if (ix > 0) minNb = Math.min(minNb, mGrid[idx - 1]);
      if (ix + 1 < wN) minNb = Math.min(minNb, mGrid[idx + 1]);
      if (iz > 0) minNb = Math.min(minNb, mGrid[idx - wN]);
      if (iz + 1 < dN) minNb = Math.min(minNb, mGrid[idx + wN]);
      if (h - minNb >= 0.95) mPals[idx] = PAL.ROCK_LIGHT;
    }
  }
  group.add(buildHeightfieldVoxelMesh(mGrid, mPals, wN, dN, x0, z0, 0.5, materialSet, {
    name: 'back-mountain-terrain',
    castShadow: true,
    receiveShadow: true,
    baseFloorY: 0,
  }));

  // Lush hillside foliage clusters & 3 Mountain Waterfalls spilling toward plunge pools & Lazy River!
  for (let i = 0; i < 42; i++) {
    const fx = -142 + detRand(i, 301) * 284;
    const fz = -112 + detRand(i, 302) * 44;
    const fy = getSlideMountainY(fx, fz);
    if (fy >= 1.5 && Math.abs(fx) > 14 && Math.abs(fx + 94) > 12 && Math.abs(fx - 92) > 12) {
      addVoxelFoliageCluster(vsFoliage, fx, fy, fz, 2.0 + detRand(i, 303), 1.4, 2.0, 400 + i, true);
    }
  }

  // Mountain Waterfalls (Central-Left cliff, Central-Right cliff, East Family cliff)
  const mountainFalls = [
    { x: -34, y: 10.5, z: -72, len: 10.5, w: 3.5 },
    { x: 36, y: 10.0, z: -72, len: 10.0, w: 3.5 },
    { x: 84, y: 12.0, z: -70, len: 12.0, w: 4.5 }, // passes right over Family Raft Slide!
  ];
  for (const wf of mountainFalls) {
    vsFoliage.fillBox(wf.x - wf.w * 0.5, wf.y - 0.5, wf.z - 2, wf.x + wf.w * 0.5, wf.y, wf.z + 0.5, PAL.ROCK_WET);
    waterSystem.addWaterfallColumn({
      origin: [wf.x, wf.y, wf.z + 0.4],
      dir: [0, -1, 0.14],
      length: wf.len,
      width: wf.w,
      speed: 7.5,
      count: 34,
    });
    waterSystem.addParticleEmitter({
      origin: [wf.x, 0.3, wf.z + wf.len * 0.14 + 0.4],
      vel: [0, 3.0, 1.0],
      spread: [wf.w * 0.5, 0.6, 0.8],
      count: 26,
      life: 0.8,
      size: 0.18,
    });
  }

  // =========================================================================
  // 2. THREE SLIDE TOWERS (45m Sky Tower, West Extreme Tower, East Family Tower)
  // =========================================================================
  const buildSlideTower = (cx, baseY, cz, halfW, deckHeights, accentPal, hasSkyCrown = false) => {
    const topY = deckHeights[deckHeights.length - 1];
    // 4 Corner open-lattice structural steel columns + intermediate braces
    for (const dx of [-halfW, halfW]) {
      for (const dz of [-halfW, halfW]) {
        vsTowers.fillBox(cx + dx - 0.625, baseY, cz + dz - 0.625, cx + dx + 0.625, topY + 3.5, cz + dz + 0.625, PAL.WHITE_WARM);
        vsTowers.fillBox(cx + dx - 0.75, baseY, cz + dz - 0.75, cx + dx + 0.75, baseY + 1.5, cz + dz + 0.75, accentPal);
      }
    }
    // Cross-bracing rings every 4m
    for (let y = baseY + 4; y < topY; y += 4.5) {
      vsTowers.fillBox(cx - halfW, y, cz - halfW, cx + halfW, y + 0.35, cz - halfW + 0.35, PAL.SKY_PALE);
      vsTowers.fillBox(cx - halfW, y, cz + halfW - 0.35, cx + halfW, y + 0.35, cz + halfW, PAL.SKY_PALE);
      vsTowers.fillBox(cx - halfW, y, cz - halfW, cx - halfW + 0.35, y + 0.35, cz + halfW, PAL.SKY_PALE);
      vsTowers.fillBox(cx + halfW - 0.35, y, cz - halfW, cx + halfW, y + 0.35, cz + halfW, PAL.SKY_PALE);
    }

    // Spiraling Central Voxel Staircase ascending through all decks!
    const stairSteps = Math.round((topY - baseY) / 0.5);
    for (let s = 0; s < stairSteps; s++) {
      const sy = baseY + s * 0.5;
      const ang = s * 0.28;
      const sr = halfW * 0.55;
      const sx = cx + Math.cos(ang) * sr;
      const sz = cz + Math.sin(ang) * sr;
      vsTowers.fillBox(sx - 1.1, sy, sz - 1.1, sx + 1.1, sy + 0.25, sz + 1.1, (s % 2 === 0) ? PAL.TILE_WHITE : accentPal);
    }

    // Launch Platform Decks + Shade Canopies + Safety Railings
    for (let d = 0; d < deckHeights.length; d++) {
      const dy = deckHeights[d];
      const dw = halfW + 1.5;
      vsTowers.fillBox(cx - dw, dy, cz - dw, cx + dw, dy + 0.5, cz + dw, PAL.WHITE_WARM);
      vsTowers.fillBox(cx - dw - 0.25, dy, cz - dw - 0.25, cx + dw + 0.25, dy + 0.25, cz + dw + 0.25, accentPal);
      vsDetail.fillBox(cx - dw, dy + 0.5, cz - dw, cx + dw, dy + 1.5, cz - dw + 0.125, PAL.METAL_WHITE);
      vsDetail.fillBox(cx - dw, dy + 0.5, cz + dw - 0.125, cx + dw, dy + 1.5, cz + dw, PAL.METAL_WHITE);
    }

    // Top Shade Canopy Roof
    vsTowers.fillBox(cx - halfW - 2.0, topY + 3.5, cz - halfW - 2.0, cx + halfW + 2.0, topY + 4.25, cz + halfW + 2.0, accentPal);
    vsTowers.fillBox(cx - halfW - 1.0, topY + 4.25, cz - halfW - 1.0, cx + halfW + 1.0, topY + 4.75, cz + halfW + 1.0, PAL.WHITE_WARM);

    if (hasSkyCrown) {
      // 45m 晴空塔 Crown: Giant Iconic Circular Ring Emblem + Windsock Pole!
      stampSkylineRingEmblem(vsTowers, cx, topY + 8.5, cz, 4.5, 'z');
      vsTowers.fillBox(cx - 0.25, topY + 4.75, cz - 0.25, cx + 0.25, topY + 13.5, cz + 0.25, PAL.METAL_WHITE);
    }
  };

  // Sky Tower: base mountain y=14, decks at 26, 37, 48 -> crown reaches y = 61m (47m structure, tallest landmark!)
  buildSlideTower(0, 14, -95, 6.0, [26, 37, 48], PAL.SKY_BRIGHT, true);
  // Animated Windsock on top of Sky Tower!
  const windsockPivot = new THREE.Group();
  windsockPivot.position.set(0, 61.0, -95);
  const sockVS = new VoxelSpace(0.25);
  for (let i = 0; i < 14; i++) {
    const r = Math.max(0.25, 0.75 - i * 0.035);
    sockVS.fillBox(i * 0.25, -r, -r, (i + 1) * 0.25, r, r, i % 4 < 2 ? PAL.CORAL_RED : PAL.WHITE_WARM);
  }
  windsockPivot.add(buildMeshesFromVoxelSpace(sockVS, materialSet, { name: 'skytower-windsock' }));
  group.add(windsockPivot);

  // West Extreme Slide Tower: base y=10, decks at 22, 34
  buildSlideTower(-94, 10, -90, 5.2, [22, 34], PAL.LAVENDER, false);
  // East Family Slide Tower: base y=8, decks at 18, 27
  buildSlideTower(92, 8, -84, 5.0, [18, 27], PAL.MINT_BRIGHT, false);

  // Tower Queue Signage
  group.add(createSignboardMesh(vsTowers, 0, 16.5, -83, 5.2, 2.5, {
    code: 'S1',
    title: '晴空塔 45m 极速区',
    subtitle: 'SKY TOWER · CENTRAL SLIDES',
    accent: '#0ea5e9',
    icon: 'arch',
  }, 0));
  group.add(createSignboardMesh(vsTowers, -94, 12.5, -79, 4.6, 2.2, {
    code: 'A1',
    title: '极限滑道区',
    subtitle: 'FUNNEL · BOWL · HALFPIPE',
    accent: '#a78bfa',
    icon: 'ring',
  }, 0));
  group.add(createSignboardMesh(vsTowers, 92, 10.5, -74, 4.6, 2.2, {
    code: 'F1',
    title: '家庭滑道 & 水上过山车',
    subtitle: 'FAMILY RAFT & COASTER',
    accent: '#34d399',
    icon: 'wave',
  }, 0));

  // 3 Swim-Ring Conveyor Belts lifting tubes up beside the 3 towers!
  const conveyors = [];
  const conveyorDefs = [
    { start: new THREE.Vector3(-9, 1.0, -70), end: new THREE.Vector3(-9, 48.0, -95) },
    { start: new THREE.Vector3(-102, 1.0, -70), end: new THREE.Vector3(-102, 34.0, -90) },
    { start: new THREE.Vector3(84, 1.0, -68), end: new THREE.Vector3(84, 27.0, -84) },
  ];
  for (let c = 0; c < conveyorDefs.length; c++) {
    const cd = conveyorDefs[c];
    const convCurve = new THREE.LineCurve3(cd.start, cd.end);
    const segCount = 240;
    for (let i = 0; i <= segCount; i++) {
      const p = convCurve.getPoint(i / segCount);
      vsTowers.fillBox(p.x - 0.85, p.y - 0.35, p.z - 0.85, p.x + 0.85, p.y, p.z + 0.85, PAL.GRAY_LIGHT);
      vsTowers.fillBox(p.x - 0.95, p.y, p.z - 0.95, p.x - 0.70, p.y + 0.35, p.z + 0.95, PAL.SKY_BRIGHT);
      vsTowers.fillBox(p.x + 0.70, p.y, p.z - 0.95, p.x + 0.95, p.y + 0.35, p.z + 0.95, PAL.SKY_BRIGHT);
      if (i > 20 && i < segCount - 10 && i % 60 === 0) {
        vsTowers.fillBox(p.x - 0.25, 0, p.z - 0.25, p.x + 0.25, p.y - 0.35, p.z + 0.25, PAL.WHITE_WARM, false);
      }
    }
    const items = [];
    for (let k = 0; k < 5; k++) {
      const ring = floatMeshes.rings[(c * 2 + k) % floatMeshes.rings.length].clone();
      group.add(ring);
      items.push({ mesh: ring, phase: k / 5 });
    }
    conveyors.push({ curve: convCurve, items });
  }

  // =========================================================================
  // 3. ALL 15+ COLORFUL SLIDES & DYNAMIC RIDE PHYSICS VEHICLES
  // =========================================================================
  const animatedRides = []; // { type, update(t, events) }

  // Helper to register a standard curve slide (geometry + water ribbon + splash + vehicles)
  const addCurveSlide = (cfg) => {
    const curve = new THREE.CatmullRomCurve3(cfg.points, false, 'catmullrom', 0.35);
    vsSlides.fillSlideCurve(curve, {
      type: cfg.type || 'flume',
      radius: cfg.radius ?? 1.15,
      wallThickness: cfg.wall ?? 0.32,
      steps: cfg.steps ?? 220,
      palMain: cfg.palMain,
      palStripe: cfg.palStripe ?? cfg.palMain,
      palGlass: cfg.palGlass ?? PAL.GLASS_CYAN,
      windowEvery: cfg.windowEvery ?? 0,
      transparentMask: cfg.transparentMask ?? null,
    });
    addSlideSupports(vsTowers, curve, cfg.supportCount ?? 9);

    if (cfg.waterWidth !== 0) {
      group.add(createSlideWaterRibbon(curve, cfg.waterWidth ?? (cfg.radius ? cfg.radius * 1.1 : 1.25), -(cfg.radius ?? 1.15) * 0.55));
    }

    const endPt = curve.getPointAt(1);
    waterSystem.addParticleEmitter({
      origin: [endPt.x, endPt.y + 0.1, endPt.z],
      vel: [0, 3.2, 3.4],
      spread: [1.1, 0.7, 1.1],
      count: cfg.splashCount ?? 20,
      life: 0.9,
      size: 0.17,
    });
    return curve;
  };

  // --- S1A. VERTICAL HIGH-SPEED FREEFALL SLIDE (x = -21) ---
  const vertCurve = addCurveSlide({
    points: [
      new THREE.Vector3(-21, 47.0, -92),
      new THREE.Vector3(-21, 42.0, -90.5),
      new THREE.Vector3(-21, 24.0, -86.5),
      new THREE.Vector3(-21, 8.0, -80.5),
      new THREE.Vector3(-21, 1.8, -73.0),
      new THREE.Vector3(-21, 0.5, -64.0),
      new THREE.Vector3(-21, 0.35, -55.0),
    ],
    type: 'flume',
    radius: 1.0,
    palMain: PAL.SLIDE_CORAL,
    palStripe: PAL.SLIDE_WHITE,
    steps: 210,
    splashCount: 28,
  });
  // Transparent Acrylic Launch Capsule at top (-21, 48.2, -92) + Countdown LEDs + Trapdoor!
  vsSlides.fillCylinder(-21, 47.0, -92, 1.25, 3.2, PAL.GLASS_CLEAR, true, 0.95);
  vsTowers.fillBox(-22.5, 50.2, -93.5, -19.5, 50.75, -90.5, PAL.SLIDE_CORAL);
  const capsuleTrapdoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.25, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 })
  );
  capsuleTrapdoor.position.set(-21, 47.1, -92);
  group.add(capsuleTrapdoor);

  const dropLeds = [];
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.1 })
    );
    led.position.set(-22.3 + i * 1.3, 50.5, -90.3);
    group.add(led);
    dropLeds.push(led);
  }
  const vertRing = floatMeshes.rings[0].clone();
  group.add(vertRing);
  animatedRides.push({
    update(t, events) {
      // Trapdoor animation + capsule countdown + dramatic accelerating freefall during Vertical Drop window
      capsuleTrapdoor.rotation.x = -events.dropTrapOpen * 1.45;
      const dp = events.dropPhase;
      for (let i = 0; i < 3; i++) {
        const lit = dp >= 0 && dp < 1.35 && dp >= i * 0.42;
        dropLeds[i].material.emissiveIntensity = lit ? 1.8 : 0.1;
      }

      let u = 0;
      if (dp >= 0 && dp < 1.3) {
        // Waiting inside launch capsule
        u = 0.01;
      } else if (dp >= 1.3 && dp <= 3.7) {
        const fallT = (dp - 1.3) / 2.4;
        // Gravity acceleration down drop, fast coast through runout
        u = clamp(fallT * fallT * (1.8 - 0.8 * fallT), 0.01, 1.0);
      } else {
        // Ambient continuous drops between showcase events
        const localU = fract(t * 0.22);
        u = localU * localU;
      }
      const pos = vertCurve.getPointAt(u);
      const tan = vertCurve.getTangentAt(u).normalize();
      vertRing.position.copy(pos).add(new THREE.Vector3(0, 0.2, 0));
      vertRing.lookAt(pos.clone().add(tan));
    },
  });

  // --- S1B. TWIN HELIX TUBES (Sky Blue & Lemon Yellow intertwined around x = -10, z = -80) ---
  const buildHelixPoints = (phaseOffset, endX) => {
    const pts = [];
    const total = 40;
    for (let i = 0; i <= total; i++) {
      const u = i / total;
      if (u < 0.8) {
        const hu = u / 0.8;
        const ang = phaseOffset + hu * Math.PI * 3.4;
        const rad = THREE.MathUtils.lerp(4.4, 3.8, hu);
        const y = THREE.MathUtils.lerp(36.8, 4.5, hu);
        const zOff = -80 + hu * 14.0;
        pts.push(new THREE.Vector3(-10 + Math.cos(ang) * rad, y, zOff + Math.sin(ang) * rad));
      } else {
        const eu = (u - 0.8) / 0.2;
        const last = pts[pts.length - 1];
        pts.push(new THREE.Vector3(
          THREE.MathUtils.lerp(last.x, endX, eu),
          THREE.MathUtils.lerp(last.y, 0.35, eu * 0.85),
          THREE.MathUtils.lerp(-63, -55, eu)
        ));
      }
    }
    return pts;
  };
  const helixA = addCurveSlide({
    points: buildHelixPoints(0, -13),
    type: 'tube',
    radius: 0.95,
    palMain: PAL.SLIDE_SKY,
    palGlass: PAL.GLASS_CLEAR,
    windowEvery: 8,
    steps: 260,
  });
  const helixB = addCurveSlide({
    points: buildHelixPoints(Math.PI, -6),
    type: 'tube',
    radius: 0.95,
    palMain: PAL.SLIDE_YELLOW,
    palGlass: PAL.GLASS_CLEAR,
    windowEvery: 8,
    steps: 260,
  });
  const helixVehicles = [
    { curve: helixA, mesh: floatMeshes.rings[1].clone(), speed: 0.145, phase: 0.0 },
    { curve: helixA, mesh: floatMeshes.rings[3].clone(), speed: 0.145, phase: 0.5 },
    { curve: helixB, mesh: floatMeshes.rings[2].clone(), speed: 0.145, phase: 0.25 },
    { curve: helixB, mesh: floatMeshes.rings[4].clone(), speed: 0.145, phase: 0.75 },
  ];
  for (const hv of helixVehicles) {
    group.add(hv.mesh);
    animatedRides.push({
      update(t) {
        const u = fract(t * hv.speed + hv.phase);
        const pos = hv.curve.getPointAt(u);
        const tan = hv.curve.getTangentAt(u).normalize();
        hv.mesh.position.copy(pos);
        hv.mesh.lookAt(pos.clone().add(tan));
      },
    });
  }

  // --- S1C. 6-LANE RAINBOW MAT RACER (x in [-0.5, +13.5], 6 parallel lanes down wave humps) ---
  const rainbowPals = [PAL.SLIDE_CORAL, PAL.SLIDE_ORANGE, PAL.SLIDE_YELLOW, PAL.SLIDE_GREEN, PAL.SLIDE_SKY, PAL.SLIDE_LAVENDER];
  const racerCurves = [];
  const racerMats = [];
  const racerRankLamps = [];
  for (let lane = 0; lane < 6; lane++) {
    const lx = -0.5 + lane * 2.45;
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const z = THREE.MathUtils.lerp(-89, -55, u);
      const baseSlope = THREE.MathUtils.lerp(28.5, 0.35, Math.pow(u, 0.85));
      const waveHump = Math.sin(u * Math.PI * 5.0) * 1.15 * Math.sin(u * Math.PI);
      pts.push(new THREE.Vector3(lx, Math.max(0.35, baseSlope + waveHump), z));
    }
    const rCurve = addCurveSlide({
      points: pts,
      type: 'flume',
      radius: 0.78,
      wall: 0.22,
      steps: 170,
      palMain: rainbowPals[lane],
      palStripe: PAL.SLIDE_WHITE,
      supportCount: lane % 2 === 0 ? 7 : 0,
      splashCount: 14,
    });
    racerCurves.push(rCurve);
    const matMesh = floatMeshes.mats[lane].clone();
    group.add(matMesh);
    racerMats.push(matMesh);
  }
  // Finish Rank Gantry above Rainbow Racer splash pool
  vsTowers.fillBox(-2.0, 0, -57.5, -1.25, 5.5, -56.75, PAL.WHITE_WARM);
  vsTowers.fillBox(13.0, 0, -57.5, 13.75, 5.5, -56.75, PAL.WHITE_WARM);
  vsTowers.fillBox(-2.0, 5.25, -57.5, 13.75, 6.25, -56.75, PAL.SKY_BRIGHT);
  for (let lane = 0; lane < 6; lane++) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.8, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfde047, emissiveIntensity: 0.1 })
    );
    lamp.position.set(-0.5 + lane * 2.45, 5.75, -56.6);
    group.add(lamp);
    racerRankLamps.push(lamp);
  }
  animatedRides.push({
    update(t, events) {
      const re = events.raceElapsed;
      const raceT = re >= 0 ? clamp(re / 3.4, 0, 1.05) : fract(t * 0.20);
      const laneOffsets = [1.04, 0.98, 1.08, 0.95, 1.02, 0.99];
      for (let lane = 0; lane < 6; lane++) {
        const u = clamp(raceT * laneOffsets[lane], 0, 1);
        const pos = racerCurves[lane].getPointAt(u);
        const tan = racerCurves[lane].getTangentAt(u).normalize();
        racerMats[lane].position.copy(pos).add(new THREE.Vector3(0, 0.15, 0));
        racerMats[lane].lookAt(pos.clone().add(tan));
        const finished = u >= 0.96;
        racerRankLamps[lane].material.emissiveIntensity = finished ? (lane === 2 ? 2.2 : 1.3) : 0.1;
      }
    },
  });

  // --- S1D. AQUA LOOP 360° TRANSPARENT LOOP SLIDE (x = +23) ---
  const loopPts = [
    new THREE.Vector3(11, 47.0, -92),
    new THREE.Vector3(17, 36.0, -86),
    new THREE.Vector3(21, 20.0, -79),
    new THREE.Vector3(22, 14.5, -72), // enter loop bottom
    new THREE.Vector3(23, 19.5, -65), // ascending side
    new THREE.Vector3(24, 27.0, -68), // apex upside down!
    new THREE.Vector3(25, 21.0, -75), // descending side
    new THREE.Vector3(26, 12.5, -71), // exit loop bottom
    new THREE.Vector3(26, 5.5, -64),
    new THREE.Vector3(26, 0.4, -55),
  ];
  const loopCurve = addCurveSlide({
    points: loopPts,
    type: 'tube',
    radius: 1.05,
    palMain: PAL.SLIDE_MINT,
    palGlass: PAL.GLASS_CYAN,
    transparentMask: (u) => u > 0.25 && u < 0.80, // entire 360 loop is transparent acrylic!
    steps: 280,
    splashCount: 24,
  });
  const loopRing = floatMeshes.rings[4].clone();
  group.add(loopRing);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.26);
      // Accelerate down entry & through loop
      const shaped = clamp(Math.pow(u, 0.82), 0, 1);
      const pos = loopCurve.getPointAt(shaped);
      const tan = loopCurve.getTangentAt(shaped).normalize();
      loopRing.position.copy(pos);
      loopRing.lookAt(pos.clone().add(tan));
    },
  });

  // =========================================================================
  // 4. BACK-LEFT EXTREME SLIDES (Tornado Funnel, Space Bowl, U-Halfpipe, Black Hole)
  // =========================================================================
  // --- A1A. GIANT TORNADO FUNNEL (center mouth (-120, 17, -68)) ---
  const funnelIn = addCurveSlide({
    points: [
      new THREE.Vector3(-97, 33.8, -90),
      new THREE.Vector3(-110, 29.0, -86),
      new THREE.Vector3(-119, 23.0, -80),
      new THREE.Vector3(-121, 18.0, -75),
    ],
    type: 'tube',
    radius: 1.25,
    palMain: PAL.SLIDE_PINK,
    palStripe: PAL.SLIDE_WHITE,
    steps: 110,
    waterWidth: 0,
  });
  // Voxel Flared Sideways Funnel Horn (-121, 18, -75) -> mouth at (-121, 14, -62)
  const funnelAxisStart = new THREE.Vector3(-121, 18.0, -75);
  const funnelAxisEnd = new THREE.Vector3(-121, 14.0, -62);
  const fDir = new THREE.Vector3().subVectors(funnelAxisEnd, funnelAxisStart).normalize();
  const fRight = new THREE.Vector3(1, 0, 0);
  const fUp = new THREE.Vector3().crossVectors(fRight, fDir).normalize();
  for (let s = 0; s <= 112; s++) {
    const u = s / 112;
    const center = new THREE.Vector3().lerpVectors(funnelAxisStart, funnelAxisEnd, u);
    const r = THREE.MathUtils.lerp(1.5, 6.8, Math.pow(u, 0.85));
    const stripePal = Math.floor(u * 12) % 2 === 0 ? PAL.SLIDE_PINK : PAL.SLIDE_WHITE;
    const aN = Math.max(48, Math.ceil((2 * Math.PI * r) / 0.16));
    for (let a = 0; a < aN; a++) {
      const ang = (a / aN) * Math.PI * 2;
      const px = center.x + fRight.x * Math.cos(ang) * r + fUp.x * Math.sin(ang) * r;
      const py = center.y + fRight.y * Math.cos(ang) * r + fUp.y * Math.sin(ang) * r;
      const pz = center.z + fRight.z * Math.cos(ang) * r + fUp.z * Math.sin(ang) * r;
      vsSlides.setWorld(px, py, pz, stripePal);
      vsSlides.setWorld(px, py - 0.25, pz, stripePal);
    }
  }
  const funnelOut = addCurveSlide({
    points: [
      new THREE.Vector3(-121, 7.6, -63),
      new THREE.Vector3(-120, 3.2, -58),
      new THREE.Vector3(-118, 0.35, -55),
    ],
    type: 'flume',
    radius: 1.5,
    palMain: PAL.SLIDE_PINK,
    palStripe: PAL.SLIDE_WHITE,
    steps: 70,
    splashCount: 24,
  });
  const funnelRaft = floatMeshes.familyRafts[2].clone();
  funnelRaft.scale.setScalar(0.75);
  group.add(funnelRaft);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.16);
      if (u < 0.26) {
        const p = funnelIn.getPointAt(u / 0.26);
        funnelRaft.position.copy(p);
        funnelRaft.rotation.set(0, 0, 0);
      } else if (u < 0.80) {
        // Pendulum wall oscillation inside Giant Tornado Funnel!
        const fu = (u - 0.26) / 0.54;
        const c = new THREE.Vector3().lerpVectors(funnelAxisStart, funnelAxisEnd, 0.25 + fu * 0.65);
        const r = THREE.MathUtils.lerp(2.4, 5.2, fu) - 0.6;
        const swingAngle = -Math.PI * 0.5 + Math.sin(fu * Math.PI * 4.5) * 1.15 * (1 - fu * 0.35);
        const px = c.x + Math.cos(swingAngle) * r;
        const py = c.y + Math.sin(swingAngle) * r;
        const pz = c.z;
        funnelRaft.position.set(px, py, pz);
        funnelRaft.rotation.set(0, 0, swingAngle + Math.PI * 0.5);
      } else {
        const p = funnelOut.getPointAt((u - 0.80) / 0.20);
        funnelRaft.position.copy(p).add(new THREE.Vector3(0, 0.25, 0));
        funnelRaft.rotation.set(0, 0, 0);
      }
    },
  });

  // --- A1B. GIANT SPACE BOWL (center (-76, 17, -72)) ---
  const bowlCenter = new THREE.Vector3(-76, 16.5, -72);
  const bowlIn = addCurveSlide({
    points: [
      new THREE.Vector3(-90, 33.8, -88),
      new THREE.Vector3(-84, 26.0, -82),
      new THREE.Vector3(-80, 19.5, -78),
      new THREE.Vector3(-76 + 6.4, 17.0, -72),
    ],
    type: 'tube',
    radius: 1.0,
    palMain: PAL.SLIDE_LAVENDER,
    palStripe: PAL.SLIDE_SKY,
    steps: 120,
  });
  // Voxel Space Bowl Dish
  for (let iy = 0; iy < 22; iy++) {
    const u = iy / 22;
    const y = 11.5 + iy * 0.25;
    const rOuter = THREE.MathUtils.lerp(1.8, 7.5, Math.sqrt(u));
    const pal = iy % 4 === 0 ? PAL.SLIDE_SKY : PAL.SLIDE_LAVENDER;
    vsSlides.fillCylinder(bowlCenter.x, y, bowlCenter.z, rOuter + 0.4, 0.25, pal, true, rOuter - 0.15);
  }
  vsTowers.fillBox(bowlCenter.x - 5.5, 0, bowlCenter.z - 5.5, bowlCenter.x - 4.75, 13.5, bowlCenter.z - 4.75, PAL.WHITE_WARM);
  vsTowers.fillBox(bowlCenter.x + 4.75, 0, bowlCenter.z + 4.75, bowlCenter.x + 5.5, 13.5, bowlCenter.z + 5.5, PAL.WHITE_WARM);
  waterSystem.addWaterfallColumn({
    origin: [bowlCenter.x, 11.5, bowlCenter.z],
    dir: [0, -1, 0],
    length: 11.5,
    width: 1.8,
    speed: 9.0,
    count: 26,
  });
  const bowlRing = floatMeshes.rings[5].clone();
  group.add(bowlRing);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.155 + 0.35);
      if (u < 0.28) {
        const p = bowlIn.getPointAt(u / 0.28);
        bowlRing.position.copy(p);
      } else if (u < 0.85) {
        // Accelerating inward vortex spiral around Space Bowl wall!
        const bu = (u - 0.28) / 0.57;
        const r = THREE.MathUtils.lerp(6.4, 1.4, bu);
        const angle = bu * bu * Math.PI * 7.5 + bu * Math.PI * 3.0;
        const y = THREE.MathUtils.lerp(16.8, 11.6, bu);
        bowlRing.position.set(bowlCenter.x + Math.cos(angle) * r, y, bowlCenter.z + Math.sin(angle) * r);
        bowlRing.rotation.set(0.35, -angle, 0.25);
      } else {
        // Plunge through central hole into splash pool!
        const du = (u - 0.85) / 0.15;
        bowlRing.position.set(bowlCenter.x, THREE.MathUtils.lerp(11.6, -0.1, du * du), bowlCenter.z);
        bowlRing.rotation.set(0, 0, 0);
      }
    },
  });

  // --- A1C. U-HALFPIPE BOOMERANGO (x = -96, z in [-86, -56]) ---
  const halfpipeCurve = addCurveSlide({
    points: [
      new THREE.Vector3(-96, 33.0, -86),
      new THREE.Vector3(-96, 18.0, -78),
      new THREE.Vector3(-96, 4.5, -70),   // valley bottom
      new THREE.Vector3(-96, 10.0, -61),
      new THREE.Vector3(-96, 19.5, -56),  // high curved boomerang wall!
    ],
    type: 'wideFlume',
    radius: 2.2,
    palMain: PAL.SLIDE_YELLOW,
    palStripe: PAL.SLIDE_MINT,
    steps: 180,
    splashCount: 16,
  });
  const halfpipeRaft = floatMeshes.doubleTubes[0].clone();
  group.add(halfpipeRaft);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.18 + 0.12);
      // Drop from 0 -> 0.96, stall at high wall crest, slide backward to valley (0.48)!
      let s;
      if (u < 0.55) {
        const p = u / 0.55;
        s = Math.sin(p * Math.PI * 0.5) * 0.96;
      } else {
        const p = (u - 0.55) / 0.45;
        s = THREE.MathUtils.lerp(0.96, 0.48, p * p);
      }
      const pos = halfpipeCurve.getPointAt(s);
      const tan = halfpipeCurve.getTangentAt(s).normalize();
      halfpipeRaft.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0));
      halfpipeRaft.lookAt(pos.clone().add(tan));
    },
  });

  // --- A1D. BLACK HOLE TUBE (Deep Navy with glowing starlight & neon rings on far west) ---
  const blackHoleCurve = addCurveSlide({
    points: [
      new THREE.Vector3(-100, 33.8, -88),
      new THREE.Vector3(-118, 27.0, -86),
      new THREE.Vector3(-135, 19.0, -80),
      new THREE.Vector3(-136, 10.0, -68),
      new THREE.Vector3(-128, 3.0, -60),
      new THREE.Vector3(-114, 0.35, -56),
    ],
    type: 'tube',
    radius: 1.05,
    palMain: PAL.SLIDE_NAVY,
    palStripe: PAL.EMIT_CYAN,
    palGlass: PAL.GLASS_PINK,
    windowEvery: 16,
    steps: 220,
    splashCount: 18,
  });
  // Add glowing neon starlight rings wrapping around exterior/interior of Black Hole Tube
  for (let i = 2; i <= 14; i += 2) {
    const p = blackHoleCurve.getPointAt(i / 16);
    const ringPals = [PAL.EMIT_CYAN, PAL.EMIT_PINK, PAL.EMIT_GOLD, PAL.EMIT_MINT];
    vsSlides.fillEllipsoid(p.x, p.y, p.z, 1.45, 1.45, 1.45, (ix, iy, iz) => {
      const d = Math.hypot(ix * 0.25 - p.x, iy * 0.25 - p.y, iz * 0.25 - p.z);
      return d > 1.28 ? ringPals[i % ringPals.length] : -1;
    }, false);
  }
  const bhRing = floatMeshes.rings[0].clone();
  group.add(bhRing);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.16 + 0.6);
      const pos = blackHoleCurve.getPointAt(u);
      const tan = blackHoleCurve.getTangentAt(u).normalize();
      bhRing.position.copy(pos);
      bhRing.lookAt(pos.clone().add(tan));
    },
  });

  // =========================================================================
  // 5. BACK-RIGHT FAMILY ZONE & WATER COASTER (East Wing)
  // =========================================================================
  // --- F1A. FAMILY 4-SEAT RAFT SLIDE (Mint Green & White, winding through waterfall!) ---
  const familyCurve = addCurveSlide({
    points: [
      new THREE.Vector3(89, 26.8, -84),
      new THREE.Vector3(73, 21.0, -78),
      new THREE.Vector3(75, 15.0, -70),
      new THREE.Vector3(84, 9.8, -68), // right under mountain waterfall at (84, 12, -70)!
      new THREE.Vector3(89, 4.5, -62),
      new THREE.Vector3(80, 0.35, -55),
    ],
    type: 'wideFlume',
    radius: 2.0,
    palMain: PAL.SLIDE_MINT,
    palStripe: PAL.SLIDE_WHITE,
    steps: 200,
    waterWidth: 2.2,
    splashCount: 28,
  });
  const famRaft = floatMeshes.familyRafts[0].clone();
  group.add(famRaft);
  animatedRides.push({
    update(t) {
      const u = fract(t * 0.13);
      const pos = familyCurve.getPointAt(u);
      const tan = familyCurve.getTangentAt(u).normalize();
      famRaft.position.copy(pos).add(new THREE.Vector3(0, 0.35, 0));
      famRaft.lookAt(pos.clone().add(tan));
    },
  });

  // --- F1B. TWO PARENT-CHILD DOUBLE TUBES ---
  const doubleCurveA = addCurveSlide({
    points: [
      new THREE.Vector3(96, 26.8, -84),
      new THREE.Vector3(106, 19.0, -77),
      new THREE.Vector3(98, 10.5, -69),
      new THREE.Vector3(97, 3.0, -61),
      new THREE.Vector3(96, 0.35, -55),
    ],
    type: 'tube',
    radius: 1.05,
    palMain: PAL.SLIDE_PINK,
    palGlass: PAL.GLASS_CLEAR,
    windowEvery: 9,
    steps: 180,
  });
  const doubleCurveB = addCurveSlide({
    points: [
      new THREE.Vector3(98, 18.0, -82),
      new THREE.Vector3(111, 13.0, -74),
      new THREE.Vector3(106, 6.5, -66),
      new THREE.Vector3(107, 0.35, -55),
    ],
    type: 'tube',
    radius: 1.05,
    palMain: PAL.SLIDE_SKY,
    palGlass: PAL.GLASS_CLEAR,
    windowEvery: 9,
    steps: 160,
  });
  const dtA = floatMeshes.doubleTubes[1].clone();
  const dtB = floatMeshes.doubleTubes[2].clone();
  group.add(dtA, dtB);
  animatedRides.push({
    update(t) {
      const uA = fract(t * 0.17 + 0.1);
      const pA = doubleCurveA.getPointAt(uA);
      dtA.position.copy(pA);
      dtA.lookAt(pA.clone().add(doubleCurveA.getTangentAt(uA)));

      const uB = fract(t * 0.19 + 0.55);
      const pB = doubleCurveB.getPointAt(uB);
      dtB.position.copy(pB);
      dtB.lookAt(pB.clone().add(doubleCurveB.getTangentAt(uB)));
    },
  });

  // --- F1C. THREE SHORT GENTLE WAVE SLIDES ON RIGHT SLOPE ---
  const shortCols = [PAL.SLIDE_YELLOW, PAL.SLIDE_MINT, PAL.SLIDE_CORAL];
  for (let i = 0; i < 3; i++) {
    const sx = 113 + i * 2.8;
    const sc = addCurveSlide({
      points: [
        new THREE.Vector3(sx, 7.5, -73),
        new THREE.Vector3(sx, 5.2, -68),
        new THREE.Vector3(sx, 3.6, -63),
        new THREE.Vector3(sx, 1.8, -59),
        new THREE.Vector3(sx, 0.35, -55),
      ],
      type: 'flume',
      radius: 0.85,
      palMain: shortCols[i],
      steps: 80,
      supportCount: 0,
      splashCount: 10,
    });
    const mat = floatMeshes.mats[(i + 1) % 6].clone();
    group.add(mat);
    animatedRides.push({
      update(t) {
        const u = fract(t * 0.25 + i * 0.33);
        const p = sc.getPointAt(u);
        mat.position.copy(p).add(new THREE.Vector3(0, 0.15, 0));
        mat.lookAt(p.clone().add(sc.getTangentAt(u)));
      },
    });
  }

  // --- F1D. WATER COASTER WITH UPHILL WATER-JET BOOSTERS (crossing over Lazy River to Mid-Right Pool!) ---
  const coasterPts = [
    new THREE.Vector3(96, 26.8, -82),   // start on Family Tower
    new THREE.Vector3(116, 17.5, -78),  // first drop
    new THREE.Vector3(128, 12.0, -70),  // valley 1
    new THREE.Vector3(139, 18.5, -56),  // uphill booster crest 1!
    new THREE.Vector3(146, 10.5, -42),  // plunging high OVER Lazy River!
    new THREE.Vector3(141, 15.5, -28),  // uphill booster crest 2!
    new THREE.Vector3(128, 7.5, -18),   // valley 3
    new THREE.Vector3(118, 10.5, -14),  // uphill booster crest 3!
    new THREE.Vector3(106, 0.35, -14),  // splashdown in Mid-Right Coaster Pool!
  ];
  const coasterCurve = addCurveSlide({
    points: coasterPts,
    type: 'wideFlume',
    radius: 1.35,
    palMain: PAL.SLIDE_ORANGE,
    palStripe: PAL.SLIDE_WHITE,
    steps: 280,
    supportCount: 16,
    splashCount: 32,
  });
  // Uphill water-jet booster nozzles spraying forward along uphill slopes!
  for (const boosterU of [0.30, 0.56, 0.78]) {
    const bp = coasterCurve.getPointAt(boosterU);
    const bt = coasterCurve.getTangentAt(boosterU).normalize();
    waterSystem.addParticleEmitter({
      origin: [bp.x, bp.y - 0.5, bp.z],
      vel: [bt.x * 7.5, bt.y * 7.5 + 1.5, bt.z * 7.5],
      spread: [0.35, 0.35, 0.35],
      count: 18,
      life: 0.65,
      size: 0.16,
    });
  }
  const coasterRaftA = floatMeshes.doubleTubes[0].clone();
  const coasterRaftB = floatMeshes.doubleTubes[1].clone();
  group.add(coasterRaftA, coasterRaftB);
  animatedRides.push({
    update(t) {
      for (const [idx, raft] of [[0, coasterRaftA], [1, coasterRaftB]]) {
        const u = fract(t * 0.13 + idx * 0.5);
        const pos = coasterCurve.getPointAt(u);
        const tan = coasterCurve.getTangentAt(u).normalize();
        raft.position.copy(pos).add(new THREE.Vector3(0, 0.25, 0));
        raft.lookAt(pos.clone().add(tan));
      }
    },
  });

  // Back Row Palms along mountain ridge & promenade
  for (const [px, pz, s] of [
    [-46, -68, 81], [46, -68, 82], [-134, -92, 83], [134, -84, 84],
    [-64, -86, 85], [64, -82, 86], [-152, -74, 87], [152, -70, 88],
  ]) {
    const py = getSlideMountainY(px, pz);
    registerPalm(px, py, pz, 8.2, px > 0 ? 0.5 : -0.5, 0.4, s);
  }

  group.add(buildMeshesFromVoxelSpace(vsFoliage, materialSet, { skipBottomFaces: true, name: 'back-mountain-foliage' }));
  group.add(buildMeshesFromVoxelSpace(vsTowers, materialSet, { name: 'back-slide-towers' }));
  group.add(buildMeshesFromVoxelSpace(vsSlides, materialSet, { computeAO: false, name: 'back-colorful-slides' }));
  group.add(buildMeshesFromVoxelSpace(vsDetail, materialSet, { computeAO: false, name: 'back-detail-voxels' }));

  const update = (t) => {
    const events = getMasterEvents(t);

    // Windsock fluttering at top of 45m Sky Tower
    windsockPivot.rotation.y = 0.4 + Math.sin(t * 1.9) * 0.22;
    windsockPivot.rotation.z = Math.sin(t * 4.8) * 0.1;

    // Swim-ring conveyor belts lifting empty rings to tower tops
    for (let c = 0; c < conveyors.length; c++) {
      const conv = conveyors[c];
      for (const item of conv.items) {
        const u = fract(t * 0.08 + item.phase);
        const p = conv.curve.getPoint(u);
        item.mesh.position.set(p.x, p.y + 0.25, p.z);
        item.mesh.rotation.set(0.65, 0, 0);
      }
    }

    for (const r of animatedRides) {
      r.update(t, events);
    }
  };

  return { group, update };
}
