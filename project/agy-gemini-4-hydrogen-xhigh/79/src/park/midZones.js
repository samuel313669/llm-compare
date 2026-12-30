import * as THREE from 'three';
import { PAL } from '../voxel/palette.js';
import { VoxelSpace } from '../voxel/VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from '../voxel/materials.js';
import {
  addVoxelPalmTree,
  addVoxelFoliageCluster,
  addVoxelUmbrellaSet,
  addVoxelCabana,
  detRand,
} from '../voxel/prefabs.js';
import {
  createSignboardMesh,
  createWaveCountdownDisplay,
  stampSkylineRingEmblem,
} from './signage.js';
import { lazyRiverCurve } from './layout.js';
import { getMasterEvents, getWavePoolSurfaceY, detHash } from './events.js';

export function buildMidZones(scene, materialSet, waterSystem, floatMeshes, palmCrownAnchors) {
  const vs = new VoxelSpace(0.25);
  const vsDetail = new VoxelSpace(0.125);
  const group = new THREE.Group();
  group.name = 'mid-zones';
  scene.add(group);

  const registerPalm = (cx, y, cz, h, lx, lz, seed) => {
    const tip = addVoxelPalmTree(vs, cx, y, cz, h, lx, lz, seed);
    palmCrownAnchors.push({ x: tip.topX, y: tip.topY, z: tip.topZ, seed, scale: 0.92 + (seed % 4) * 0.1 });
  };

  // =========================================================================
  // 1. SUPER WAVE POOL, SANDY BEACH, CABANAS & WAVE MACHINE HOUSE (Mid-Center)
  // =========================================================================
  // Beach Umbrellas & Loungers in neat alternating rows (z = 32.5 and z = 40.5)
  const umbrellaColors = [PAL.SKY_BRIGHT, PAL.YELLOW_LEMON, PAL.PINK_SAKURA, PAL.MINT_BRIGHT];
  let uIdx = 0;
  for (const bz of [32.5, 40.5]) {
    for (let bx = -42; bx <= 42; bx += 12) {
      if (Math.abs(bx) < 6 && bz > 38) continue; // keep center walkway clear from Main Bridge!
      addVoxelUmbrellaSet(vs, bx, 0.25, bz, umbrellaColors[uIdx % umbrellaColors.length], true, -1);
      uIdx++;
    }
  }

  // Two Lifeguard High Towers flanking the beach
  for (const lx of [-53, 53]) {
    const lz = 34;
    for (const dx of [-1.25, 1.0]) {
      for (const dz of [-1.25, 1.0]) {
        vs.fillBox(lx + dx, 0.25, lz + dz, lx + dx + 0.25, 3.25, lz + dz + 0.25, PAL.WHITE_WARM);
      }
    }
    vs.fillBox(lx - 1.5, 3.25, lz - 1.5, lx + 1.5, 3.5, lz + 1.5, PAL.SKY_BRIGHT);
    vs.fillBox(lx - 1.75, 5.5, lz - 1.75, lx + 1.75, 6.0, lz + 1.75, PAL.WHITE_WARM);
    vs.fillBox(lx - 1.25, 6.0, lz - 1.25, lx + 1.25, 6.35, lz + 1.25, PAL.YELLOW_LEMON);
    vs.fillBox(lx - 0.5, 3.5, lz + 1.5, lx + 0.5, 4.25, lz + 1.75, PAL.CORAL_RED); // rescue buoy
  }

  // Private Cabanas lining left & right edges of Wave Pool + rear beach corners
  const cabanaColors = [PAL.SKY_BRIGHT, PAL.YELLOW_LEMON, PAL.PINK_SAKURA, PAL.MINT_BRIGHT];
  for (let i = 0; i < 4; i++) {
    const cz = -16 + i * 11;
    addVoxelCabana(vs, -56 + i * 3.2, 0.25, cz, cabanaColors[i % 4], 'x+');
    addVoxelCabana(vs, 56 - i * 3.2, 0.25, cz, cabanaColors[(i + 2) % 4], 'x-');
  }
  addVoxelCabana(vs, -58, 0.25, 41, PAL.SKY_BRIGHT, 'z-');
  addVoxelCabana(vs, 58, 0.25, 41, PAL.PINK_SAKURA, 'z-');

  // Wave Machine Backdrop Building (x in [-28, +28], z in [-36, -28])
  vs.fillBox(-28, 0, -36, 28, 10.5, -28.5, PAL.WHITE_WARM);
  vs.fillBox(-29, 10.5, -36.5, 29, 11.5, -28.0, PAL.SKY_BRIGHT);
  // Wave chamber grates at waterline
  for (let gx = -24; gx <= 24; gx += 4) {
    vs.fillBox(gx - 1.25, -1.5, -28.75, gx + 1.25, 1.5, -28.0, PAL.SKY_DEEP);
  }
  // Giant Skyline Emblem flanking left & right of countdown screen
  stampSkylineRingEmblem(vs, -18, 6.0, -28.25, 3.0, 'z');
  stampSkylineRingEmblem(vs, 18, 6.0, -28.25, 3.0, 'z');

  // Wave Machine Countdown Screen + Launch Indicator Lamps + Bunting Flags
  const waveScreen = createWaveCountdownDisplay();
  waveScreen.mesh.position.set(0, 6.2, -28.25);
  group.add(waveScreen.mesh);

  const waveLamps = [];
  for (const lx of [-10, -7, 7, 10]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 0.2 })
    );
    lamp.position.set(lx, 9.6, -28.2);
    group.add(lamp);
    waveLamps.push(lamp);
  }

  // Animated colorful bunting flag string across Wave Machine roof
  const waveBunting = [];
  const buntingPals = [PAL.SKY_BRIGHT, PAL.YELLOW_LEMON, PAL.PINK_SAKURA, PAL.MINT_BRIGHT, PAL.CORAL_RED];
  for (let i = 0; i < 19; i++) {
    const bx = -27 + i * 3.0;
    const fvs = new VoxelSpace(0.25);
    fvs.fillBox(-0.5, -0.75, -0.125, 0.5, 0, 0.125, buntingPals[i % buntingPals.length]);
    fvs.fillBox(-0.25, -1.25, -0.125, 0.25, -0.75, 0.125, buntingPals[i % buntingPals.length]);
    const fm = buildMeshesFromVoxelSpace(fvs, materialSet, { name: `wave-bunting-${i}` });
    fm.position.set(bx, 11.75, -28.1);
    group.add(fm);
    waveBunting.push({ mesh: fm, idx: i });
  }

  // Floating Buoy Lane Lines inside Wave Pool
  for (const bz of [-8, 12]) {
    const tW = (bz + 28) / 54;
    const halfW = THREE.MathUtils.lerp(27, 46, tW);
    for (let bx = -halfW + 2; bx <= halfW - 2; bx += 2.2) {
      const bvs = new VoxelSpace(0.125);
      bvs.fillBox(-0.25, -0.125, -0.25, 0.25, 0.25, 0.25, (Math.round(bx) % 2 === 0) ? PAL.CORAL_RED : PAL.WHITE_WARM);
      const bm = buildMeshesFromVoxelSpace(bvs, materialSet, { name: 'wave-buoy' });
      bm.position.set(bx, -0.25, bz);
      group.add(bm);
      // Tag for wave-riding update
      if (!group.userData.buoys) group.userData.buoys = [];
      group.userData.buoys.push({ mesh: bm, x: bx, z: bz });
    }
  }

  // 15 Empty Floating Swim Rings & 4 Pool Float Beds inside Wave Pool
  const wavePoolFloats = [];
  for (let i = 0; i < 19; i++) {
    const isBed = i >= 15;
    const src = isBed
      ? floatMeshes.floatBeds[i % floatMeshes.floatBeds.length]
      : floatMeshes.rings[i % floatMeshes.rings.length];
    const clone = src.clone();
    const baseZ = -18 + detHash(i, 41) * 38;
    const tW = (baseZ + 28) / 54;
    const maxW = THREE.MathUtils.lerp(24, 42, tW);
    const baseX = (detHash(i, 42) - 0.5) * 2 * maxW;
    group.add(clone);
    wavePoolFloats.push({ mesh: clone, baseX, baseZ, seed: i + 1, isBed });
  }

  // =========================================================================
  // 2. LAZY RIVER: 5 DISTINCT BRIDGES, CRYSTAL TUNNEL, WATERFALL CURTAIN, SPRAY ARCH, CANNONS & DOCKS
  // =========================================================================
  // Bridge 1: Wide Ceremonial Main Bridge (x in [-11, +11], z in [47, 61])
  for (let iz = 47; iz <= 61; iz += 0.25) {
    const u = (iz - 54) / 7;
    const archY = Math.round((1.5 - u * u * 1.1) * 4) * 0.25;
    vs.fillBox(-10, archY - 0.5, iz, 10, archY, iz + 0.25, Math.abs(Math.round(iz)) % 2 === 0 ? PAL.TILE_WHITE : PAL.TILE_SKY_PALE);
    // Detail 0.125m railings on sides
    vsDetail.fillBox(-10, archY, iz, -9.75, archY + 1.0, iz + 0.25, PAL.WHITE_WARM);
    vsDetail.fillBox(9.75, archY, iz, 10, archY + 1.0, iz + 0.25, PAL.WHITE_WARM);
    vsDetail.fillBox(-10, archY + 0.875, iz, -9.75, archY + 1.125, iz + 0.25, PAL.SKY_BRIGHT);
    vsDetail.fillBox(9.75, archY + 0.875, iz, 10, archY + 1.125, iz + 0.25, PAL.SKY_BRIGHT);
  }

  // Bridge 2: West Wooden Footbridge (x in [-153, -139], z in [7, 13])
  for (let ix = -153; ix <= -139; ix += 0.25) {
    const u = (ix + 146) / 7;
    const archY = Math.round((1.4 - u * u * 1.15) * 4) * 0.25;
    vs.fillBox(ix, archY - 0.35, 7.5, ix + 0.25, archY, 12.5, Math.round(ix * 2) % 2 === 0 ? PAL.WOOD_WARM : PAL.WOOD_LIGHT);
    vsDetail.fillBox(ix, archY, 7.5, ix + 0.25, archY + 0.875, 7.75, PAL.WOOD_DARK);
    vsDetail.fillBox(ix, archY, 12.25, ix + 0.25, archY + 0.875, 12.5, PAL.WOOD_DARK);
  }

  // Bridge 3: East Arched White & Lemon Bridge (x in [139, 153], z in [11, 17])
  for (let ix = 139; ix <= 153; ix += 0.25) {
    const u = (ix - 146) / 7;
    const archY = Math.round((2.2 - u * u * 1.8) * 4) * 0.25;
    vs.fillBox(ix, archY - 0.5, 11.5, ix + 0.25, archY, 16.5, PAL.WHITE_WARM);
    vsDetail.fillBox(ix, archY, 11.5, ix + 0.25, archY + 1.0, 11.75, PAL.YELLOW_LEMON);
    vsDetail.fillBox(ix, archY, 16.25, ix + 0.25, archY + 1.0, 16.5, PAL.YELLOW_LEMON);
  }

  // Bridge 4: Crystal & LED River Tunnel + Mountain Path Crossing Overhead (x in [-56, -24], z in [-53, -39])
  for (let tx = -56; tx <= -24; tx += 0.5) {
    for (let tz = -52.5; tz <= -39.5; tz += 0.25) {
      const u = (tz + 46) / 6.5;
      const archInnerY = Math.max(0.5, 4.5 - u * u * 4.0);
      const topPathY = 5.5 + Math.cos((tx + 40) * 0.08) * 0.4;
      const iyIn = Math.round(archInnerY * 4) * 0.25;
      const iyTop = Math.round(topPathY * 4) * 0.25;
      if (iyTop > iyIn) {
        const isEdge = Math.abs(tx + 40) > 14.5;
        vs.fillBox(tx, iyIn, tz, tx + 0.5, iyTop - 0.25, tz + 0.25, isEdge ? PAL.ROCK_MID : PAL.ROCK_DARK);
        // Mountain trail surface on top of tunnel!
        const isTrail = Math.abs(tx + 40) <= 2.5;
        vs.fillBox(tx, iyTop - 0.25, tz, tx + 0.5, iyTop, tz + 0.25, isTrail ? PAL.WOOD_LIGHT : PAL.GRASS_MID);
      }
    }
    // Glowing Crystal Clusters & Colored LED Light Strips inside the Tunnel ceiling/walls!
    if (Math.abs(tx) % 4 < 0.6) {
      vs.fillBox(tx, 2.2, -51.25, tx + 0.75, 3.5, -50.5, (Math.floor(tx) % 8 === 0) ? PAL.EMIT_CYAN : PAL.EMIT_PINK);
      vs.fillBox(tx, 2.2, -41.5, tx + 0.75, 3.5, -40.75, (Math.floor(tx) % 8 === 0) ? PAL.EMIT_GOLD : PAL.EMIT_MINT);
    }
    vs.fillBox(tx, 4.0, -46.25, tx + 0.5, 4.25, -45.75, PAL.EMIT_CYAN);
  }
  addVoxelFoliageCluster(vs, -50, 5.5, -46, 2.2, 1.4, 2.2, 61);
  addVoxelFoliageCluster(vs, -30, 5.5, -46, 2.2, 1.4, 2.2, 62);

  // Bridge 5: North-East Slide Access Sky-Blue Bridge (x in [58, 66], z in [-52, -40])
  for (let iz = -52; iz <= -40; iz += 0.25) {
    const u = (iz + 46) / 6;
    const archY = Math.round((1.5 - u * u * 1.1) * 4) * 0.25;
    vs.fillBox(59.5, archY - 0.35, iz, 64.5, archY, iz + 0.25, PAL.SKY_BRIGHT);
    vsDetail.fillBox(59.5, archY, iz, 59.75, archY + 0.875, iz + 0.25, PAL.WHITE_WARM);
    vsDetail.fillBox(64.25, archY, iz, 64.5, archY + 0.875, iz + 0.25, PAL.WHITE_WARM);
  }

  // Lazy River Waterfall Curtain Overhang (x in [14, 30], z = -42) -> river passes BEHIND falling water curtain!
  vs.fillBox(13, 0, -42.5, 15, 6.0, -39.5, PAL.ROCK_MID);
  vs.fillBox(29, 0, -42.5, 31, 6.0, -39.5, PAL.ROCK_MID);
  vs.fillBox(13, 5.25, -42.5, 31, 6.75, -39.5, PAL.ROCK_LIGHT);
  vs.fillBox(13.5, 6.75, -42.0, 30.5, 7.25, -40.0, PAL.GRASS_SUN);
  waterSystem.addWaterfallColumn({
    origin: [22, 5.5, -41.2],
    dir: [0, -1, 0.06],
    length: 5.8,
    width: 13.5,
    speed: 6.2,
    count: 68,
  });
  waterSystem.addParticleEmitter({
    origin: [22, 0.0, -41.0],
    vel: [0, 2.2, 0.5],
    spread: [6.5, 0.6, 0.8],
    count: 42,
    life: 0.75,
    size: 0.16,
  });

  // Lazy River Spray Arch (East leg: x = 146, z = -10)
  const archCols = [PAL.CORAL_RED, PAL.YELLOW_LEMON, PAL.MINT_BRIGHT, PAL.SKY_BRIGHT, PAL.PINK_SAKURA];
  for (let a = 0; a <= 18; a++) {
    const theta = (a / 18) * Math.PI;
    const ax = 146 + Math.cos(theta) * 5.8;
    const ay = Math.sin(theta) * 5.2;
    vs.fillBox(ax - 0.5, ay, -10.75, ax + 0.5, ay + 0.75, -9.25, archCols[a % archCols.length]);
    if (a >= 3 && a <= 15 && a % 3 === 0) {
      waterSystem.addParticleEmitter({
        origin: [ax, ay - 0.1, -10],
        vel: [-Math.cos(theta) * 0.8, -2.2, 0],
        spread: [0.3, 0.3, 0.4],
        gravity: -8.5,
        count: 7,
        life: 0.9,
        size: 0.13,
        mode: 'arch',
      });
    }
  }

  // 3 Shore Water Cannons aiming into Lazy River
  for (const [cx, cz, vx, vz] of [[-138, 28, -5.5, 0], [138, 28, 5.5, 0], [-84, 47, 0, 5.2]]) {
    vs.fillCylinder(cx, 0.25, cz, 0.75, 1.0, PAL.SKY_BRIGHT);
    vs.fillBox(cx - 0.25, 1.25, cz - 0.25, cx + 0.25, 1.75, cz + 0.25, PAL.YELLOW_LEMON);
    waterSystem.addParticleEmitter({
      origin: [cx, 1.5, cz],
      vel: [vx, 3.8, vz],
      spread: [0.25, 0.25, 0.25],
      count: 14,
      life: 1.1,
      size: 0.15,
    });
  }

  // 2 Lazy River Boarding Docks with Steps, Handrails & Tube Racks
  for (const [dx, dz] of [[-62, 60.5], [64, 60.5]]) {
    vs.fillBox(dx - 5, 0, dz - 2, dx + 5, 0.5, dz + 2, PAL.WOOD_WARM);
    vs.fillBox(dx - 4, -0.5, dz - 3.5, dx + 4, 0.0, dz - 2, PAL.WOOD_LIGHT);
    vsDetail.fillBox(dx - 5, 0.5, dz + 1.75, dx + 5, 1.375, dz + 2, PAL.METAL_WHITE);
    // Tube rack stacked with swim rings
    vs.fillBox(dx + 3.5, 0.5, dz - 0.5, dx + 5.0, 2.5, dz + 1.5, PAL.SKY_BRIGHT);
    vsDetail.fillBox(dx + 3.75, 0.75, dz, dx + 4.75, 1.125, dz + 1.0, PAL.SLIDE_YELLOW);
    vsDetail.fillBox(dx + 3.75, 1.375, dz, dx + 4.75, 1.75, dz + 1.0, PAL.SLIDE_PINK);
  }

  // Tropical Canopy Palms & Ferns around South-West & South-East Lazy River curves
  for (let i = 0; i < 10; i++) {
    const swx = -134 + i * 4.5;
    const swz = 38 + Math.sin(i) * 4;
    addVoxelFoliageCluster(vs, swx, 0.25, swz, 2.0, 1.4, 2.0, 100 + i, true);
    if (i % 3 === 0) registerPalm(swx - 2, 0.25, swz + 1.5, 7.5, 0.5, 0.3, 40 + i);
  }
  for (let i = 0; i < 10; i++) {
    const sex = 132 - i * 4.5;
    const sez = 38 + Math.cos(i) * 4;
    addVoxelFoliageCluster(vs, sex, 0.25, sez, 2.0, 1.4, 2.0, 200 + i, true);
    if (i % 3 === 0) registerPalm(sex + 2, 0.25, sez + 1.5, 7.5, -0.5, 0.3, 50 + i);
  }

  // 18 Empty Swim Rings & Double Tubes drifting smoothly clockwise along Lazy River
  const riverFloats = [];
  for (let i = 0; i < 18; i++) {
    const isDouble = i % 4 === 0;
    const src = isDouble
      ? floatMeshes.doubleTubes[i % floatMeshes.doubleTubes.length]
      : floatMeshes.rings[i % floatMeshes.rings.length];
    const clone = src.clone();
    group.add(clone);
    riverFloats.push({
      mesh: clone,
      phase: i / 18,
      lateral: (detHash(i, 88) - 0.5) * 4.5,
      speed: 0.015 + (i % 3) * 0.0012,
      seed: i,
    });
  }

  // =========================================================================
  // 3. ACTIVITY POOL & CASCADING HOT SPRINGS (Mid-Left: x in [-128, -76], z in [-32, +34])
  // =========================================================================
  // Lily-Pad Float Crossing across Activity Pool (z = +16) + Overhead Climbing Cargo Net
  const lilyPads = [];
  for (let i = 0; i < 7; i++) {
    const lx = -121 + i * 5.8;
    const lz = 16 + (i % 2 === 0 ? -1.4 : 1.4);
    const lvs = new VoxelSpace(0.25);
    lvs.fillCylinder(0, -0.15, 0, 1.35, 0.3, PAL.MINT_BRIGHT);
    lvs.fillCylinder(0, 0.15, 0, 1.1, 0.15, PAL.GRASS_SUN);
    const lm = buildMeshesFromVoxelSpace(lvs, materialSet, { name: `lilypad-${i}` });
    lm.position.set(lx, -0.25, lz);
    group.add(lm);
    lilyPads.push({ mesh: lm, baseX: lx, baseZ: lz, idx: i });
  }
  // Overhead Climbing Cargo Net Portal above Lily-Pad Crossing
  vs.fillBox(-125, 0, 14, -124, 4.5, 18, PAL.WHITE_WARM);
  vs.fillBox(-82, 0, 14, -81, 4.5, 18, PAL.WHITE_WARM);
  for (let nx = -124; nx <= -82; nx += 1.5) {
    vsDetail.fillBox(nx, 4.25, 14.5, nx + 0.125, 4.375, 17.5, PAL.SKY_BRIGHT);
  }
  for (let nz = 14.5; nz <= 17.5; nz += 1.0) {
    vsDetail.fillBox(-124, 4.25, nz, -82, 4.375, nz + 0.125, PAL.YELLOW_LEMON);
  }

  // Over-Water Cantilevered Climbing Wall (x in [-118, -106], z = 0.5, leaning out over pool!)
  for (let y = 0; y < 22; y++) {
    const wy = y * 0.25;
    const overhang = (y / 22) * 1.5;
    vs.fillBox(-118, wy, -0.5 + overhang, -106, wy + 0.25, 0.75 + overhang, PAL.WHITE_WARM);
    // Colorful voxel climbing holds
    if (y > 2 && y % 3 === 0) {
      const hx = -116 + ((y * 7) % 9);
      const holdPals = [PAL.CORAL_RED, PAL.YELLOW_LEMON, PAL.SKY_BRIGHT, PAL.MINT_BRIGHT];
      vsDetail.fillBox(hx, wy, 0.75 + overhang, hx + 0.375, wy + 0.25, 1.0 + overhang, holdPals[y % 4]);
    }
  }

  // 2 Water Basketball Hoops inside Activity Pool
  for (const bz of [9, 24]) {
    vs.fillBox(-81.5, -0.25, bz - 0.25, -81.0, 2.5, bz + 0.25, PAL.WHITE_WARM);
    vs.fillBox(-82.25, 1.75, bz - 1.0, -81.5, 3.0, bz + 1.0, PAL.SKY_BRIGHT);
    vsDetail.fillBox(-83.0, 1.875, bz - 0.375, -82.25, 2.0, bz + 0.375, PAL.ORANGE_SUN);
    // Floating voxel basketball
    vs.fillEllipsoid(-85, -0.1, bz, 0.35, 0.35, 0.35, PAL.ORANGE_SUN);
  }

  // 4 Cascading Circular Hot Spring Pools (Mid-Left Rear: z in [-28, -4])
  const spas = [
    { x: -116, z: -22, r: 7.5, y: 2.25, waterY: 2.05 },
    { x: -101, z: -18, r: 8.5, y: 1.50, waterY: 1.30 },
    { x: -87, z: -22, r: 8.0, y: 0.75, waterY: 0.55 },
    { x: -103, z: -8, r: 7.4, y: 0.75, waterY: 0.55 },
  ];
  for (const sp of spas) {
    // Stone basin rim & submerged floor
    vs.fillCylinder(sp.x, 0, sp.z, sp.r, sp.y - 0.5, PAL.TILE_SPA_STONE);
    vs.fillCylinder(sp.x, sp.y - 0.5, sp.z, sp.r, 0.75, PAL.TILE_SPA_STONE, true, sp.r - 1.0);
    // Rising massage jet bubbles
    waterSystem.addParticleEmitter({
      origin: [sp.x, sp.waterY - 0.4, sp.z],
      vel: [0, 0.9, 0],
      spread: [2.4, 0.2, 2.4],
      gravity: 0.6,
      count: 26,
      life: 1.1,
      size: 0.14,
      mode: 'bubble',
    });
  }
  // Overflow cascading water streams between tiered spas!
  waterSystem.addWaterfallColumn({ origin: [-109, 2.05, -20], dir: [0.85, -1, 0.2], length: 1.4, width: 2.5, speed: 3.5, count: 14 });
  waterSystem.addWaterfallColumn({ origin: [-94, 1.30, -20], dir: [0.85, -1, -0.2], length: 1.4, width: 2.5, speed: 3.5, count: 14 });
  waterSystem.addWaterfallColumn({ origin: [-102, 1.30, -12], dir: [0, -1, 0.75], length: 1.4, width: 2.5, speed: 3.5, count: 14 });
  // Surrounding wooden spa deck, loungers & lush private greenery
  vs.fillBox(-130, 0, -33, -76, 0.25, -29, PAL.WOOD_WARM);
  addVoxelUmbrellaSet(vs, -127, 0.25, -27, PAL.MINT_BRIGHT, true, 1);
  addVoxelUmbrellaSet(vs, -79, 0.25, -27, PAL.YELLOW_LEMON, true, 1);
  registerPalm(-128, 0.25, -16, 7.8, 0.5, 0.3, 71);
  registerPalm(-78, 0.25, -14, 7.5, -0.5, 0.3, 72);
  addVoxelFoliageCluster(vs, -128, 0.25, -6, 2.2, 1.5, 2.2, 73, true);
  group.add(createSignboardMesh(vs, -76, 2.0, 16, 4.0, 1.9, {
    code: 'B1',
    title: '活动池 · 温泉泡池',
    subtitle: 'ACTIVITY & HOT SPRINGS',
    accent: '#34d399',
    icon: 'wave',
  }, Math.PI * 0.5));

  // First-Aid & Hydration Station (x = -76, z = +34)
  vs.fillBox(-79, 0, 32, -73, 3.25, 36, PAL.WHITE_WARM);
  vs.fillBox(-79.25, 3.25, 31.75, -72.75, 3.75, 36.25, PAL.CORAL_RED);
  vs.fillBox(-76.5, 1.5, 36.0, -75.5, 2.75, 36.25, PAL.CORAL_RED);
  vs.fillBox(-77.0, 2.0, 36.0, -75.0, 2.35, 36.25, PAL.CORAL_RED);

  // =========================================================================
  // 4. SURF SIMULATOR & WATER COASTER SPLASH POOL (Mid-Right: x in [+78, +132])
  // =========================================================================
  // Surf Simulator (FlowRider) at (102, 0, 16)
  // Padded side walls + rising curved wave ramp from z=8 (y=0.25) up to z=24 (y=4.25)
  vs.fillBox(91, 0, 5, 93, 2.5, 27, PAL.SKY_BRIGHT);
  vs.fillBox(111, 0, 5, 113, 2.5, 27, PAL.SKY_BRIGHT);
  for (let iz = 8; iz <= 24; iz += 0.25) {
    const u = (iz - 8) / 16;
    const rampY = Math.round((0.35 + u * u * 3.85) * 4) * 0.25;
    vs.fillBox(93, 0, iz, 111, rampY, iz + 0.25, PAL.SLIDE_CYAN);
  }
  vs.fillBox(91, 0, 24, 113, 4.75, 27, PAL.YELLOW_LEMON); // back recovery wall pad
  // High-speed continuous standing surf wave water sheet & churning white foam crest!
  waterSystem.addWaterfallColumn({
    origin: [102, 0.55, 8.5],
    dir: [0, 0.24, 1.0],
    length: 14.5,
    width: 15.0,
    speed: 11.5,
    count: 75,
  });
  waterSystem.addParticleEmitter({
    origin: [102, 3.6, 21.5],
    vel: [0, 2.8, -3.5],
    spread: [6.8, 0.8, 1.2],
    count: 60,
    life: 0.7,
    size: 0.18,
  });
  // Spectator Bleacher Grandstands & Surfboard Rack
  for (let tier = 0; tier < 4; tier++) {
    vs.fillBox(114 + tier * 1.25, 0, 7, 115.25 + tier * 1.25, 0.75 + tier * 0.75, 25, PAL.WHITE_WARM);
    vs.fillBox(114 + tier * 1.25, 0.75 + tier * 0.75, 7, 115.25 + tier * 1.25, 1.0 + tier * 0.75, 25, PAL.SKY_BRIGHT);
  }
  vs.fillBox(114, 4.5, 6.5, 120, 5.0, 25.5, PAL.WHITE_WARM); // canopy roof
  // Surfboard rack with 6 colorful surfboards standing along front-left edge
  const sbPals = [PAL.YELLOW_LEMON, PAL.PINK_CORAL, PAL.SKY_BRIGHT, PAL.MINT_BRIGHT, PAL.ORANGE_SUN, PAL.LAVENDER];
  vs.fillBox(84, 0, 21, 90, 1.25, 22.25, PAL.WOOD_WARM);
  for (let s = 0; s < 6; s++) {
    vsDetail.fillBox(84.5 + s * 0.875, 0.25, 21.25, 85.0 + s * 0.875, 2.375, 21.625, sbPals[s]);
  }
  group.add(createSignboardMesh(vs, 84, 2.0, 12, 4.0, 1.9, {
    code: 'C1',
    title: '冲浪模拟器',
    subtitle: 'FLOWRIDER SURFING',
    accent: '#0ea5e9',
    icon: 'wave',
  }, -Math.PI * 0.5));

  // Water Coaster Exit Platform & Signage at Splash Pool (106, -14)
  vs.fillBox(123, 0, -24, 128, 1.25, -4, PAL.WOOD_WARM);
  group.add(createSignboardMesh(vs, 86, 2.0, -14, 4.2, 2.0, {
    code: 'C2',
    title: '水上过山车终点池',
    subtitle: 'WATER COASTER SPLASH',
    accent: '#fb923c',
    icon: 'ring',
  }, -Math.PI * 0.5));

  // Tropical Promenade Landscaping separating Wave Pool from Surf & Activity Zones
  for (const [px, pz, s] of [
    [68, 28, 91], [68, 4, 92], [68, -20, 93], [82, 34, 94], [126, 36, 95],
    [-68, 26, 96], [-68, -2, 97], [-68, -26, 98], [-132, 4, 99], [134, -34, 100],
  ]) {
    registerPalm(px, 0.0, pz, 8.0, px > 0 ? 0.35 : -0.35, 0.25, s);
    addVoxelFoliageCluster(vs, px, 0.0, pz, 1.8, 1.0, 1.8, s + 200, true);
  }
  // Poolside Drink & Towel Shade Kiosk between Wave Pool & Surf Zone (x = 72, z = 12)
  vs.fillBox(69, 0, 9, 75, 3.25, 15, PAL.WHITE_WARM);
  vs.fillBox(68.5, 3.25, 8.5, 75.5, 3.75, 15.5, PAL.YELLOW_LEMON);
  addVoxelUmbrellaSet(vs, 76, 0.25, 22, PAL.SKY_BRIGHT, true, -1);
  addVoxelUmbrellaSet(vs, 76, 0.25, 30, PAL.PINK_SAKURA, true, -1);

  group.add(buildMeshesFromVoxelSpace(vs, materialSet, { name: 'mid-zones-voxels' }));
  group.add(buildMeshesFromVoxelSpace(vsDetail, materialSet, { name: 'mid-zones-detail' }));

  const update = (t) => {
    const events = getMasterEvents(t);
    const waveOn = events.waveLightsOn;

    // Update Wave Machine LED Countdown & Siren Lamps
    waveScreen.update(events.waveCountdown, waveOn);
    for (let i = 0; i < waveLamps.length; i++) {
      const pulse = waveOn ? (Math.sin(t * 9.0 + i) * 0.5 + 0.5) : 0.05;
      waveLamps[i].material.emissiveIntensity = waveOn ? 0.6 + pulse * 1.4 : 0.15;
    }

    // Bunting flags fluttering in breeze
    for (const b of waveBunting) {
      b.mesh.rotation.x = 0.15 + Math.sin(t * 4.5 + b.idx * 0.7) * 0.22;
    }

    // Wave Pool floating swim rings, float beds & buoys riding analytical waves (slight phase lag!)
    for (const fl of wavePoolFloats) {
      const driftZ = Math.sin(t * 0.45 + fl.seed) * 1.4 + (waveOn ? 1.5 : 0.0);
      const wx = fl.baseX + Math.sin(t * 0.32 + fl.seed * 1.7) * 1.1;
      const wz = THREE.MathUtils.clamp(fl.baseZ + driftZ, -22, 23);
      const tLag = t - 0.16; // slightly behind water surface for realistic inertia!
      const wy = getWavePoolSurfaceY(wx, wz, tLag);
      const yNext = getWavePoolSurfaceY(wx, wz + 0.5, tLag);
      const pitch = Math.atan2(yNext - wy, 0.5);
      fl.mesh.position.set(wx, wy - 0.05, wz);
      fl.mesh.rotation.set(-pitch * 0.8, t * 0.15 + fl.seed, Math.sin(t * 1.4 + fl.seed) * 0.08);
    }
    if (group.userData.buoys) {
      for (const bu of group.userData.buoys) {
        bu.mesh.position.y = getWavePoolSurfaceY(bu.x, bu.z, t);
      }
    }

    // Lazy River continuous floating tubes & gentle bobbing
    for (const rf of riverFloats) {
      const u = (rf.phase + t * rf.speed) % 1;
      const pos = lazyRiverCurve.getPointAt(u);
      const tan = lazyRiverCurve.getTangentAt(u).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x);
      rf.mesh.position.set(
        pos.x + right.x * rf.lateral,
        -0.25 + Math.sin(t * 2.2 + rf.seed) * 0.04,
        pos.z + right.z * rf.lateral
      );
      rf.mesh.rotation.y = Math.atan2(tan.x, tan.z) + Math.sin(t * 0.4 + rf.seed) * 0.35;
    }

    // Activity Pool bobbing lily-pad floats
    for (const lp of lilyPads) {
      lp.mesh.position.y = -0.25 + Math.sin(t * 2.1 + lp.idx * 0.9) * 0.06;
    }
  };

  return { group, update };
}
