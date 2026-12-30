import * as THREE from 'three';
import { PALETTE, createRNG, snap } from './palette.js';
import { VoxelBatcher, VoxelGrid, MAT } from './voxelEngine.js';
import {
  createParkGateSignTexture,
  createRideBadgeTexture,
  createParkMapTexture,
  createWaveCountdownScreen,
  createAnimeVoxelMaterial,
} from './materials.js';
import { getMountainHeight } from './terrainAndPools.js';

/**
 * Helper: attach a crisp graphic signboard mesh (white/sky-blue/lemon unified design)
 */
export function createSignMesh(texture, width, height) {
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds all Front-Row, Middle-Row, Lazy River scenic features, Tropical Vegetation,
 * Unified Signage, and returns references to dynamic props (tipping bucket, water wheels,
 * cabana curtains, bunting flags, palm crowns, wave countdown screen, beacon lights).
 */
export function buildFrontAndMidZones(scene, voxelMat) {
  const group = new THREE.Group();
  group.name = 'FrontAndMidZones';
  scene.add(group);

  const batch = new VoxelBatcher(0.25);
  const microBatch = new VoxelBatcher(0.125);
  const emissiveBatch = new VoxelBatcher(0.25);

  const dynamicRefs = {
    waveScreen: null,
    waveBeacons: [],
    buntingFlags: [],
    cabanaCurtains: [],
    umbrellaTops: [],
    giantBucketPivot: null,
    miniBuckets: [],
    waterWheels: [],
    lilyPads: [],
    palmCrowns: [],
    tunnelCrystalsPos: [],
    waterCannonNozzles: [],
    sprayArchPositions: [],
    mushroomPositions: [],
    animalSpouts: [],
  };

  // =========================================================================
  // 1. ENTRANCE PLAZA, GRAND GATE, SERVICE BUILDINGS & MAP (§4)
  // =========================================================================
  const py = 2.5; // Plaza deck elevation

  // --- Grand Entrance Gate (x = -21..+21, z = +109, rising to y = 16.5m) ---
  // Left & Right white voxel tower piers with sky-blue recessed accents
  for (const gx of [-15.5, 15.5]) {
    batch.addBox(gx - 3.5, py, 106.5, gx + 3.5, py + 10.0, 111.5, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(gx - 3.75, py + 2.0, 106.25, gx + 3.75, py + 2.75, 111.75, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(gx - 3.75, py + 8.5, 106.25, gx + 3.75, py + 9.25, 111.75, PALETTE.lemon, { mat: MAT.PAINT });
    // Ticket booths built right into outer flanks!
    const tx = gx < 0 ? gx - 5.5 : gx + 5.5;
    batch.addBox(tx - 2.5, py, 107.25, tx + 2.5, py + 3.5, 110.75, PALETTE.whiteWarm, { mat: MAT.PAINT });
    batch.addBox(tx - 2.75, py + 3.5, 106.75, tx + 2.75, py + 4.25, 111.25, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(tx - 1.75, py + 1.25, 110.75, tx + 1.75, py + 2.75, 111.0, PALETTE.glassTint, { mat: MAT.TILE });
  }
  // Sweeping stepped sky-blue roof arch spanning the full 42m entrance!
  for (let ix = -22; ix < 22; ix += 1.0) {
    const t = Math.abs(ix + 0.5) / 22;
    const curveY = snap(py + 12.25 - t * t * 3.0, 0.25);
    batch.addBox(ix, curveY - 1.25, 106.0, ix + 1.0, curveY, 112.0, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(ix, curveY, 105.5, ix + 1.0, curveY + 0.875, 112.5, PALETTE.skyBlue, { mat: MAT.PAINT });
    if (Math.abs(ix) < 16) {
      batch.addBox(ix, curveY + 0.875, 106.75, ix + 1.0, curveY + 1.25, 111.25, PALETTE.skyLight, { mat: MAT.PAINT });
    }
  }
  // Giant Circular Voxel Park Emblem crowning the center of the gate!
  batch.addSteppedRing(0, py + 15.25, 109.0, 3.25, 2.25, 0.75, PALETTE.whitePure, 'xy', { mat: MAT.PAINT });
  batch.addSteppedRing(0, py + 15.25, 109.0, 2.25, 1.5, 0.5, PALETTE.skyBlue, 'xy', { mat: MAT.PAINT });
  batch.addCenteredBox(0.75, py + 15.75, 109.0, 1.25, 1.25, 0.75, PALETTE.lemon, { mat: MAT.PAINT });

  // High-res crisp Gate Title Signboards on both front (+Z) and back (-Z)
  const gateSignTex = createParkGateSignTexture();
  const gateSignFront = createSignMesh(gateSignTex, 19.5, 4.8);
  gateSignFront.position.set(0, py + 10.6, 112.15);
  group.add(gateSignFront);
  const gateSignBack = createSignMesh(gateSignTex, 19.5, 4.8);
  gateSignBack.position.set(0, py + 10.6, 105.85);
  gateSignBack.rotation.y = Math.PI;
  group.add(gateSignBack);

  // Turnstile Gates (闸机) across entrance opening (x = -11..+11, z = +109)
  for (let tx = -10; tx <= 10; tx += 2.5) {
    microBatch.addBox(tx - 0.25, py, 108.25, tx + 0.25, py + 1.125, 109.75, PALETTE.whitePure, { mat: MAT.PAINT });
    microBatch.addBox(tx - 0.25, py + 1.0, 108.25, tx + 0.25, py + 1.25, 109.75, PALETTE.skyBlue, { mat: MAT.METAL });
    if (tx < 10) {
      microBatch.addBox(tx + 0.25, py + 0.75, 108.875, tx + 1.25, py + 0.875, 109.125, PALETTE.metalChrome, { mat: MAT.METAL });
    }
  }

  // --- Central Musical Fountain Base (x = 0, z = +88, y = 2.5) ---
  batch.addSteppedCylinder(0, py, py + 0.375, 88, 5.25, PALETTE.whitePure, { mat: MAT.TILE });
  batch.addSteppedCylinder(0, py + 0.25, py + 0.5, 88, 4.5, PALETTE.poolTileCyan, { mat: MAT.POOL_FLOOR });
  // Brass/chrome nozzle rings
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    microBatch.addCenteredBox(Math.cos(a) * 3.4, py + 0.625, 88 + Math.sin(a) * 3.4, 0.25, 0.375, 0.25, PALETTE.metalChrome, { mat: MAT.METAL });
  }
  microBatch.addCenteredBox(0, py + 0.75, 88, 0.625, 0.625, 0.625, PALETTE.skyBlue, { mat: MAT.METAL });

  // --- Two 2-Story Service Buildings flanking Entrance Plaza (§4) ---
  function buildServiceBuilding(cx, cz, signCode, signTitle, roofAccent, rooftopIcon) {
    const w = 15, d = 22, h = 8.25;
    // Main white 2-story body
    batch.addBox(cx - w * 0.5, py, cz - d * 0.5, cx + w * 0.5, py + h, cz + d * 0.5, PALETTE.whiteWarm, { mat: MAT.PAINT });
    // Sky-blue cornice & mid-floor band
    batch.addBox(cx - w * 0.5 - 0.5, py + h, cz - d * 0.5 - 0.5, cx + w * 0.5 + 0.5, py + h + 0.75, cz + d * 0.5 + 0.5, roofAccent, { mat: MAT.PAINT });
    batch.addBox(cx - w * 0.5 - 0.25, py + 4.0, cz - d * 0.5 - 0.25, cx + w * 0.5 + 0.25, py + 4.5, cz + d * 0.5 + 0.25, PALETTE.skyLight, { mat: MAT.PAINT });
    // Large blue glass windows & crisp white vertical sun louvers on plaza-facing side!
    const faceSign = cx < 0 ? 1 : -1;
    const faceX = cx + faceSign * (w * 0.5);
    for (let wz = cz - 8.5; wz <= cz + 8.5; wz += 4.25) {
      // Ground floor & second floor glazed windows
      batch.addBox(faceX - 0.125, py + 1.0, wz - 1.5, faceX + 0.125, py + 3.5, wz + 1.5, PALETTE.glassTint, { mat: MAT.TILE });
      batch.addBox(faceX - 0.125, py + 5.0, wz - 1.5, faceX + 0.125, py + 7.5, wz + 1.5, PALETTE.glassTint, { mat: MAT.TILE });
      // White sun louvers above windows
      batch.addBox(faceX, py + 3.5, wz - 1.75, faceX + faceSign * 1.25, py + 3.75, wz + 1.75, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addBox(faceX, py + 7.5, wz - 1.75, faceX + faceSign * 1.0, py + 7.75, wz + 1.75, PALETTE.whitePure, { mat: MAT.PAINT });
    }
    // Giant rooftop icon sculpture!
    const topY = py + h + 0.75;
    if (rooftopIcon === 'locker') {
      // Giant yellow/blue voxel locker key icon
      batch.addSteppedRing(cx, topY + 2.5, cz, 2.25, 1.25, 0.75, PALETTE.lemon, 'xy', { mat: MAT.PAINT });
      batch.addBox(cx - 0.5, topY + 0.25, cz - 0.375, cx + 0.5, topY + 1.5, cz + 0.375, PALETTE.lemon, { mat: MAT.PAINT });
      batch.addBox(cx - 3.5, topY + 0.25, cz - 3.0, cx + 3.5, topY + 0.75, cz + 3.0, PALETTE.skyBlue, { mat: MAT.PAINT });
    } else {
      // Giant colorful voxel swim ring icon on Visitor Center roof
      batch.addSteppedRing(cx, topY + 2.25, cz, 3.0, 1.5, 1.25, PALETTE.sakura, 'xy', { mat: MAT.SLIDE });
      batch.addBox(cx - 3.25, topY + 2.0, cz - 0.75, cx - 1.5, topY + 2.5, cz + 0.75, PALETTE.whitePure, { mat: MAT.SLIDE });
      batch.addBox(cx + 1.5, topY + 2.0, cz - 0.75, cx + 3.25, topY + 2.5, cz + 0.75, PALETTE.whitePure, { mat: MAT.SLIDE });
    }
    // Crisp signage board facing plaza
    const sTex = createRideBadgeTexture(signCode, signTitle, cx < 0 ? '#1ea7f5' : '#3ce0ad');
    const sMesh = createSignMesh(sTex, 6.2, 2.3);
    sMesh.position.set(faceX + faceSign * 0.25, py + 5.75, cz);
    sMesh.rotation.y = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    group.add(sMesh);
  }
  buildServiceBuilding(-34, 88, 'P01', '更衣室 · 储物柜', PALETTE.skyBlue, 'locker');
  buildServiceBuilding(34, 88, 'P02', '游客中心 · 泳圈租借', PALETTE.mint, 'ring');

  // --- Giant Park Directory Map Signboard at Plaza (x = +15, z = +98) ---
  batch.addBox(12.25, py, 97.75, 12.75, py + 4.5, 98.25, PALETTE.skyBlue, { mat: MAT.METAL });
  batch.addBox(17.25, py, 97.75, 17.75, py + 4.5, 98.25, PALETTE.skyBlue, { mat: MAT.METAL });
  batch.addBox(12.0, py + 1.25, 97.75, 18.0, py + 4.75, 98.25, PALETTE.whitePure, { mat: MAT.PAINT });
  const mapMesh = createSignMesh(createParkMapTexture(), 5.6, 3.2);
  mapMesh.position.set(15.0, py + 3.0, 98.3);
  group.add(mapMesh);

  // Plaza benches & raised flower beds
  for (const bx of [-16, -9, 9, 16]) {
    batch.addBox(bx - 1.5, py, 78, bx + 1.5, py + 0.5, 79, PALETTE.woodLight, { mat: MAT.WOOD });
    batch.addBox(bx - 1.5, py + 0.5, 77.75, bx + 1.5, py + 1.0, 78.0, PALETTE.whitePure, { mat: MAT.PAINT });
  }
  for (const fx of [-20, 20]) {
    for (const fz of [80, 96]) {
      batch.addBox(fx - 2.5, py, fz - 1.75, fx + 2.5, py + 0.5, fz + 1.75, PALETTE.whiteWarm, { mat: MAT.TILE });
      batch.addBox(fx - 2.0, py + 0.5, fz - 1.25, fx + 2.0, py + 0.875, fz + 1.25, PALETTE.grassLush, { mat: MAT.FOLIAGE });
      const fCols = [PALETTE.flowerPink, PALETTE.flowerYellow, PALETTE.flowerBlue, PALETTE.flowerWhite];
      for (let i = 0; i < 8; i++) {
        microBatch.addCenteredBox(fx - 1.5 + (i % 4) * 1.0, py + 1.06, fz - 0.6 + Math.floor(i / 4) * 1.2, 0.375, 0.375, 0.375, fCols[i % 4], { mat: MAT.FOLIAGE });
      }
    }
  }

  // =========================================================================
  // 2. SUPER WAVE POOL BACKDROP, BEACH UMBRELLAS, LIFEGUARDS & CABANAS (§5 & §9)
  // =========================================================================
  // --- Wave Maker Building (x = -23..+23, z = -32..-23, height 13.5m) ---
  batch.addBox(-23, 0.0, -32, 23, 12.0, -23, PALETTE.whitePure, { mat: MAT.PAINT });
  // Stepped sky-blue curved facade trim & side buttresses
  batch.addBox(-24, 0.0, -32.5, -21, 13.0, -22.5, PALETTE.skyBlue, { mat: MAT.PAINT });
  batch.addBox(21, 0.0, -32.5, 24, 13.0, -22.5, PALETTE.skyBlue, { mat: MAT.PAINT });
  batch.addBox(-24, 12.0, -32.5, 24, 13.25, -22.25, PALETTE.skyBlue, { mat: MAT.PAINT });
  batch.addBox(-21, 13.25, -31.5, 21, 14.0, -23.0, PALETTE.lemon, { mat: MAT.PAINT });
  // Wave discharge grilles along bottom waterline
  for (let gx = -18; gx <= 18; gx += 4) {
    batch.addBox(gx - 1.25, -0.5, -23.25, gx + 1.25, 2.0, -22.75, PALETTE.skyDeep, { mat: MAT.METAL });
  }
  // Giant Circular Clear Sky Emblem on left & right of countdown screen
  for (const ex of [-14.5, 14.5]) {
    batch.addSteppedRing(ex, 7.25, -22.75, 3.0, 2.0, 0.5, PALETTE.skyBlue, 'xy', { mat: MAT.PAINT });
    batch.addCenteredBox(ex + 0.75, 7.75, -22.625, 1.0, 1.0, 0.5, PALETTE.lemon, { mat: MAT.PAINT });
  }
  // Live Wave Countdown Digital Screen (center of Wave Maker wall!)
  const waveScreen = createWaveCountdownScreen();
  dynamicRefs.waveScreen = waveScreen;
  const screenMesh = createSignMesh(waveScreen.texture, 15.5, 7.2);
  screenMesh.position.set(0, 7.2, -22.82);
  group.add(screenMesh);

  // Warning Beacon Lights above Wave Maker screen (pulse during wave cycle!)
  const beaconGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  for (const bx of [-8.5, 0, 8.5]) {
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffe247 });
    const bm = new THREE.Mesh(beaconGeo, bMat);
    bm.position.set(bx, 12.6, -22.2);
    group.add(bm);
    dynamicRefs.waveBeacons.push({ mesh: bm, mat: bMat });
  }

  // Colorful Bunting Flag Strand across Wave Maker roof (§5 "机房顶上有一排彩色三角旗")
  batch.addBox(-22.5, 13.25, -23.0, -22.0, 16.5, -22.5, PALETTE.whitePure, { mat: MAT.METAL });
  batch.addBox(22.0, 13.25, -23.0, 22.5, 16.5, -22.5, PALETTE.whitePure, { mat: MAT.METAL });
  const flagCols = [PALETTE.skyBlue, PALETTE.lemon, PALETTE.sakura, PALETTE.mint, PALETTE.lavender];
  const flagGeo = new THREE.BoxGeometry(0.9, 1.1, 0.125);
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const fx = -21.5 + t * 43.0;
    const sag = Math.sin(t * Math.PI) * 1.1;
    const fMat = new THREE.MeshLambertMaterial({ color: flagCols[i % flagCols.length] });
    const fm = new THREE.Mesh(flagGeo, fMat);
    fm.position.set(fx, 15.7 - sag, -22.75);
    group.add(fm);
    dynamicRefs.buntingFlags.push({ mesh: fm, basePos: fm.position.clone(), phase: i * 0.55 });
  }

  // --- Wide Beach Umbrellas & Paired Sun Loungers (§5) ---
  const umbCols = [PALETTE.skyBlue, PALETTE.lemon, PALETTE.mint, PALETTE.sakura];
  function addBeachUmbrellaSet(cx, cz, colIndex) {
    const groundY = snap(-0.15 + ((cz - 24) / 24) * 0.90, 0.25);
    // Pole
    batch.addBox(cx - 0.125, groundY, cz - 0.125, cx + 0.125, groundY + 2.75, cz + 0.125, PALETTE.whitePure, { mat: MAT.METAL });
    // Stepped voxel umbrella canopy (animated gentle wind tilt via group)
    const uBatch = new VoxelBatcher(0.25);
    const colA = umbCols[colIndex % umbCols.length];
    uBatch.addSteppedCylinder(0, 0.0, 0.25, 0, 1.85, colA, { mat: MAT.PAINT });
    uBatch.addSteppedCylinder(0, 0.25, 0.5, 0, 1.25, PALETTE.whitePure, { mat: MAT.PAINT });
    uBatch.addSteppedCylinder(0, 0.5, 0.75, 0, 0.6, colA, { mat: MAT.PAINT });
    const uMesh = new THREE.Mesh(uBatch.buildGeometry(), voxelMat);
    uMesh.position.set(cx, groundY + 2.5, cz);
    uMesh.castShadow = true;
    group.add(uMesh);
    dynamicRefs.umbrellaTops.push({ mesh: uMesh, phase: cx * 0.17 + cz * 0.13 });

    // Paired sun loungers left & right of umbrella
    for (const lx of [cx - 1.35, cx + 1.35]) {
      batch.addBox(lx - 0.45, groundY, cz - 1.0, lx + 0.45, groundY + 0.375, cz + 1.0, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addBox(lx - 0.45, groundY + 0.375, cz + 0.45, lx + 0.45, groundY + 0.875, cz + 1.0, colA, { mat: MAT.PAINT });
    }
  }
  // 2 neatly organized rows on west & east flanks of sandy beach (leaving generous open center beach!)
  let uIdx = 0;
  for (const rowZ of [33, 41.5]) {
    for (const ux of [-42, -33, -24, -15, 15, 24, 33, 42]) {
      addBeachUmbrellaSet(ux, rowZ, uIdx++);
    }
  }

  // --- Lifeguard High Towers (2 on beach + 1 at Activity Pool + 1 at Kids Zone) ---
  function addLifeguardTower(lx, baseY, lz) {
    // 4 stilted white legs + cross braces
    for (const dx of [-1.0, 1.0]) {
      for (const dz of [-1.0, 1.0]) {
        batch.addBox(lx + dx - 0.125, baseY, lz + dz - 0.125, lx + dx + 0.125, baseY + 3.25, lz + dz + 0.125, PALETTE.whitePure, { mat: MAT.WOOD });
      }
    }
    // Platform & seat
    batch.addBox(lx - 1.25, baseY + 2.5, lz - 1.25, lx + 1.25, baseY + 2.875, lz + 1.25, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(lx - 0.5, baseY + 2.875, lz - 0.25, lx + 0.5, baseY + 3.75, lz + 0.5, PALETTE.whitePure, { mat: MAT.PAINT });
    // Red/sakura life buoy hanging on side + stepped sun roof
    batch.addSteppedRing(lx + 1.35, baseY + 2.25, lz, 0.55, 0.25, 0.25, PALETTE.sakuraDeep, 'yz', { mat: MAT.SLIDE, voxelSize: 0.125 });
    batch.addBox(lx - 1.5, baseY + 4.75, lz - 1.5, lx + 1.5, baseY + 5.125, lz + 1.5, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(lx - 1.25, baseY + 5.125, lz - 1.25, lx + 1.25, baseY + 5.5, lz + 1.25, PALETTE.skyBlue, { mat: MAT.PAINT });
    // Corner canopy posts
    for (const dx of [-1.125, 1.125]) {
      for (const dz of [-1.125, 1.125]) {
        batch.addBox(lx + dx - 0.125, baseY + 2.875, lz + dz - 0.125, lx + dx + 0.125, baseY + 4.75, lz + dz + 0.125, PALETTE.whitePure, { mat: MAT.PAINT });
      }
    }
  }
  addLifeguardTower(-47, 0.5, 34);
  addLifeguardTower(47, 0.5, 34);
  addLifeguardTower(-65, 0.0, 22);
  addLifeguardTower(-64, 1.0, 88);

  // --- 3 Floating Buoy Depth-Divider Lines across Wave Pool (§5) ---
  for (const bz of [-8, 4, 16]) {
    const hw = 22 + 26 * Math.pow((bz + 22) / 48, 0.92) - 1.0;
    const count = Math.floor((hw * 2) / 2.2);
    for (let i = 0; i <= count; i++) {
      const bx = -hw + (i / count) * (hw * 2);
      const col = i % 2 === 0 ? PALETTE.whitePure : (bz < 0 ? PALETTE.sakura : PALETTE.lemon);
      microBatch.addCenteredBox(bx, -0.1, bz, 0.375, 0.375, 0.375, col, { mat: MAT.SLIDE });
    }
  }

  // --- Private Cabanas (私人凉亭, §5 & §9) with fluttering white gauze curtains! ---
  const curtainGeo = new THREE.BoxGeometry(0.15, 2.4, 1.1);
  const curtainMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });

  function addPrivateCabana(cx, baseY, cz, roofColor, facingDir = 1) {
    // Warm timber raised deck
    batch.addBox(cx - 2.75, baseY, cz - 2.75, cx + 2.75, baseY + 0.375, cz + 2.75, PALETTE.woodLight, { mat: MAT.WOOD });
    // 4 crisp white posts
    for (const dx of [-2.25, 2.25]) {
      for (const dz of [-2.25, 2.25]) {
        batch.addBox(cx + dx - 0.18, baseY + 0.375, cz + dz - 0.18, cx + dx + 0.18, baseY + 3.25, cz + dz + 0.18, PALETTE.whitePure, { mat: MAT.PAINT });
      }
    }
    // Stepped pyramid roof in pastel accent color
    batch.addBox(cx - 3.0, baseY + 3.25, cz - 3.0, cx + 3.0, baseY + 3.625, cz + 3.0, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(cx - 2.5, baseY + 3.625, cz - 2.5, cx + 2.5, baseY + 4.125, cz + 2.5, roofColor, { mat: MAT.PAINT });
    batch.addBox(cx - 1.5, baseY + 4.125, cz - 1.5, cx + 1.5, baseY + 4.625, cz + 1.5, roofColor, { mat: MAT.PAINT });
    batch.addBox(cx - 0.5, baseY + 4.625, cz - 0.5, cx + 0.5, baseY + 5.0, cz + 0.5, PALETTE.whitePure, { mat: MAT.PAINT });
    // Inside furniture: 2 cozy sun loungers + small side table
    batch.addBox(cx - 1.4, baseY + 0.375, cz - 1.6, cx - 0.4, baseY + 0.875, cz + 0.8, PALETTE.whiteWarm, { mat: MAT.PAINT });
    batch.addBox(cx + 0.4, baseY + 0.375, cz - 1.6, cx + 1.4, baseY + 0.875, cz + 0.8, PALETTE.whiteWarm, { mat: MAT.PAINT });
    batch.addBox(cx - 0.35, baseY + 0.375, cz - 0.35, cx + 0.35, baseY + 0.875, cz + 0.35, PALETTE.woodDark, { mat: MAT.WOOD });
    // Animated fluttering white gauze curtains hanging at front corners!
    for (const czOff of [-1.75, 1.75]) {
      const cMesh = new THREE.Mesh(curtainGeo, curtainMat);
      cMesh.position.set(cx + facingDir * 2.25, baseY + 1.9, cz + czOff);
      group.add(cMesh);
      dynamicRefs.cabanaCurtains.push({ mesh: cMesh, baseX: cMesh.position.x, phase: cx * 0.2 + cz * 0.3 + czOff });
    }
  }
  const cabCols = [PALETTE.skyBlue, PALETTE.lemon, PALETTE.mint, PALETTE.sakura];
  // 4 cabanas flanking West side of Wave Pool & 4 flanking East side
  for (let i = 0; i < 4; i++) {
    const cz = -12 + i * 9.5;
    addPrivateCabana(-49.5, 0.0, cz, cabCols[i % 4], 1);
    addPrivateCabana(49.5, 0.0, cz, cabCols[(i + 2) % 4], -1);
  }

  // =========================================================================
  // 3. LAZY RIVER SCENIC ATTRACTIONS: SPRAY ARCHES, CANNONS & CRYSTAL TUNNEL (§6)
  // =========================================================================
  // 4 Colorful Stepped Voxel Spray Arches spanning East Lazy River (x = +131)
  const archCols = [PALETTE.skyBlue, PALETTE.lemon, PALETTE.sakura, PALETTE.mint];
  const archZs = [-16, -2, 12, 26];
  for (let i = 0; i < archZs.length; i++) {
    const az = archZs[i];
    const col = archCols[i];
    // Semi-circular stepped arch spanning x = 125.5..136.5, rising to y = 5.5
    for (let s = 0; s <= 18; s++) {
      const ang = (s / 18) * Math.PI;
      const ax = 131 + Math.cos(ang) * 5.75;
      const ay = Math.sin(ang) * 5.25;
      batch.addCenteredBox(ax, ay, az, 0.75, 0.75, 0.75, s % 3 === 0 ? PALETTE.whitePure : col, { mat: MAT.SLIDE });
    }
    dynamicRefs.sprayArchPositions.push(new THREE.Vector3(131, 4.9, az));
  }

  // 3 Bank-side Water Cannons (岸边水炮) aimed across Lazy River
  const cannonSpecs = [
    { x: -124, y: 0.25, z: 18, dir: [-1, 0.45, 0] },
    { x: 106, y: 0.25, z: 52.5, dir: [0, 0.45, 1] },
    { x: 96, y: 0.25, z: -35.5, dir: [0, 0.45, -1] },
  ];
  for (const cs of cannonSpecs) {
    batch.addCenteredBox(cs.x, cs.y + 0.5, cs.z, 0.75, 1.0, 0.75, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addCenteredBox(cs.x, cs.y + 1.15, cs.z, 1.1, 0.5, 0.5, PALETTE.lemon, { mat: MAT.SLIDE });
    dynamicRefs.waterCannonNozzles.push({
      origin: new THREE.Vector3(cs.x, cs.y + 1.25, cs.z),
      dir: new THREE.Vector3(...cs.dir).normalize(),
    });
  }

  // Glowing Crystal Clusters & Colorful LED Light Strips inside NW Mountain Tunnel (x = -58..-30, z = -42)!
  const crysCols = [0x45f5ff, 0xff7ec8, 0xffe857, 0x9c7cff, 0x4dffbe];
  for (let i = 0; i < 16; i++) {
    const cx = -57 + i * 1.85;
    const wallSide = i % 2 === 0 ? -47.25 : -36.75;
    const cy = 1.0 + (i % 3) * 0.75;
    const col = crysCols[i % crysCols.length];
    // Jagged voxel crystal spires jutting from tunnel walls
    emissiveBatch.addCenteredBox(cx, cy, wallSide, 0.5, 1.25, 0.5, col, { mat: MAT.SLIDE });
    emissiveBatch.addCenteredBox(cx + 0.25, cy + 0.5, wallSide + (wallSide < -42 ? 0.25 : -0.25), 0.375, 0.875, 0.375, PALETTE.whitePure, { mat: MAT.SLIDE });
    // Continuous neon ceiling light strip along tunnel arch!
    emissiveBatch.addBox(cx - 0.75, 3.85, -43.0, cx + 0.75, 4.05, -42.5, crysCols[(i + 2) % crysCols.length], { mat: MAT.SLIDE });
    emissiveBatch.addBox(cx - 0.75, 3.85, -41.5, cx + 0.75, 4.05, -41.0, crysCols[(i + 4) % crysCols.length], { mat: MAT.SLIDE });
  }

  // =========================================================================
  // 4. CHILDREN'S WATER CASTLE & GIANT TIPPING BUCKET (Front-Left, §8)
  // =========================================================================
  const ky = 1.0; // Kids deck level
  const kcx = -100, kcz = 87;

  // 5-tier Multi-Color Water Play Castle!
  const castleTowers = [
    { x: kcx, z: kcz, w: 7.0, h: 11.5, col: PALETTE.skyBlue, roof: PALETTE.lemon },
    { x: kcx - 8.5, z: kcz - 3.0, w: 5.0, h: 7.5, col: PALETTE.sakura, roof: PALETTE.skyBlue },
    { x: kcx + 8.5, z: kcz - 2.5, w: 5.0, h: 8.5, col: PALETTE.mint, roof: PALETTE.sakura },
    { x: kcx - 6.5, z: kcz + 6.5, w: 4.5, h: 5.5, col: PALETTE.lemon, roof: PALETTE.mint },
    { x: kcx + 6.5, z: kcz + 6.5, w: 4.5, h: 6.25, col: PALETTE.lavender, roof: PALETTE.lemon },
  ];
  for (const ct of castleTowers) {
    // Corner support pillars
    const hw = ct.w * 0.5 - 0.375;
    for (const dx of [-hw, hw]) {
      for (const dz of [-hw, hw]) {
        batch.addBox(ct.x + dx - 0.25, ky - 0.25, ct.z + dz - 0.25, ct.x + dx + 0.25, ky + ct.h, ct.z + dz + 0.25, PALETTE.whitePure, { mat: MAT.PAINT });
      }
    }
    // Multi-level colorful platforms & safety railings every 2.5m
    const floors = Math.floor(ct.h / 2.5);
    for (let fl = 1; fl <= floors; fl++) {
      const fy = ky + fl * 2.5;
      batch.addBox(ct.x - ct.w * 0.5, fy - 0.375, ct.z - ct.w * 0.5, ct.x + ct.w * 0.5, fy, ct.z + ct.w * 0.5, fl % 2 === 0 ? ct.col : PALETTE.whiteWarm, { mat: MAT.PAINT });
      // Bright railings
      batch.addBox(ct.x - ct.w * 0.5, fy + 0.625, ct.z - ct.w * 0.5, ct.x + ct.w * 0.5, fy + 0.875, ct.z - ct.w * 0.5 + 0.25, ct.col, { mat: MAT.PAINT });
      batch.addBox(ct.x - ct.w * 0.5, fy + 0.625, ct.z + ct.w * 0.5 - 0.25, ct.x + ct.w * 0.5, fy + 0.875, ct.z + ct.w * 0.5, ct.col, { mat: MAT.PAINT });
    }
    // Cute stepped peaked voxel roof (on side towers; center tower holds the Giant Tipping Bucket!)
    if (ct.x !== kcx) {
      const ry = ky + ct.h;
      for (let st = 0; st < 5; st++) {
        const rw = ct.w * 0.55 - st * 0.5;
        if (rw < 0.35) break;
        batch.addBox(ct.x - rw, ry + st * 0.5, ct.z - rw, ct.x + rw, ry + (st + 1) * 0.5, ct.z + rw, st % 2 === 0 ? ct.roof : PALETTE.whitePure, { mat: MAT.PAINT });
      }
    }
  }
  // Connecting bridges & net walkways between castle towers!
  batch.addBox(kcx - 6.5, ky + 5.0, kcz - 3.5, kcx - 2.5, ky + 5.375, kcz - 1.5, PALETTE.woodLight, { mat: MAT.WOOD });
  batch.addBox(kcx + 2.5, ky + 5.0, kcz - 3.0, kcx + 6.5, ky + 5.375, kcz - 1.0, PALETTE.woodLight, { mat: MAT.WOOD });
  batch.addBox(kcx - 6.0, ky + 2.5, kcz + 2.0, kcx + 6.0, ky + 2.875, kcz + 4.0, PALETTE.woodLight, { mat: MAT.WOOD });
  // 3 Mini Kids Slides coming off the castle!
  const miniSlideDirs = [
    { x0: kcx - 8.5, y0: ky + 5.0, z0: kcz + 0.0, x1: kcx - 15.0, y1: ky + 0.5, z1: kcz + 2.0, col: PALETTE.lemon },
    { x0: kcx + 8.5, y0: ky + 5.0, z0: kcz + 0.5, x1: kcx + 15.0, y1: ky + 0.5, z1: kcz + 2.5, col: PALETTE.sakura },
    { x0: kcx, y0: ky + 5.0, z0: kcz + 3.5, x1: kcx, y1: ky + 0.5, z1: kcz + 11.5, col: PALETTE.mint },
  ];
  for (const ms of miniSlideDirs) {
    for (let s = 0; s <= 16; s++) {
      const t = s / 16;
      const sx = ms.x0 + (ms.x1 - ms.x0) * t;
      const sy = ms.y0 + (ms.y1 - ms.y0) * Math.pow(t, 0.85);
      const sz = ms.z0 + (ms.z1 - ms.z0) * t;
      batch.addCenteredBox(sx, sy, sz, 1.75, 0.375, 1.75, ms.col, { mat: MAT.SLIDE });
    }
  }
  // Short colorful Mini Spiral Slide on West edge of Kids Pool!
  for (let s = 0; s <= 28; s++) {
    const t = s / 28;
    const ang = t * Math.PI * 2.5;
    const sx = -121 + Math.cos(ang) * 2.4;
    const sz = 92 + Math.sin(ang) * 2.4;
    const sy = ky + 4.5 * (1 - t);
    batch.addCenteredBox(sx, sy, sz, 1.25, 0.375, 1.25, s % 4 < 2 ? PALETTE.skyBlue : PALETTE.lemon, { mat: MAT.SLIDE });
  }
  batch.addBox(-121.375, ky, 91.625, -120.625, ky + 5.25, 92.375, PALETTE.whitePure, { mat: MAT.METAL });

  // --- GIANT TIPPING BUCKET RIG atop Center Castle Tower (y = 14.5m, §8 & §17.2) ---
  // Twin vertical pivot stanchions + top water supply pipe
  batch.addBox(kcx - 2.75, ky + 11.5, kcz - 0.5, kcx - 2.0, ky + 14.75, kcz + 0.5, PALETTE.whitePure, { mat: MAT.METAL });
  batch.addBox(kcx + 2.0, ky + 11.5, kcz - 0.5, kcx + 2.75, ky + 14.75, kcz + 0.5, PALETTE.whitePure, { mat: MAT.METAL });
  batch.addBox(kcx - 0.375, ky + 11.5, kcz - 2.5, kcx + 0.375, ky + 16.5, kcz - 1.75, PALETTE.skyBlue, { mat: MAT.METAL });
  batch.addBox(kcx - 0.375, ky + 16.0, kcz - 2.0, kcx + 0.375, ky + 16.5, kcz + 0.25, PALETTE.skyBlue, { mat: MAT.METAL });

  // Pivot group for the Giant Stepped-Voxel Tipping Bucket (rotates around X to dump toward +Z!)
  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(kcx, ky + 13.75, kcz);
  const bkBatch = new VoxelBatcher(0.25);
  // Wide flared lemon-yellow & sky-blue stepped voxel bucket!
  for (let h = 0; h < 12; h++) {
    const r = 1.45 + h * 0.08;
    const col = (h === 11 || h === 5) ? PALETTE.skyBlue : (h % 2 === 0 ? PALETTE.lemon : PALETTE.lemonDeep);
    if (h === 0) {
      bkBatch.addSteppedCylinder(0, -1.25, -1.0, 0, r, PALETTE.whitePure, { mat: MAT.SLIDE });
    } else {
      bkBatch.addSteppedRing(0, -1.25 + h * 0.25, 0, r, r - 0.35, 0.25, col, 'xz', { mat: MAT.SLIDE });
    }
  }
  // Clear Sky splash emblem band & axle shaft
  bkBatch.addBox(-2.25, -0.125, -0.125, 2.25, 0.125, 0.125, PALETTE.metalChrome, { mat: MAT.METAL });
  const bucketMesh = new THREE.Mesh(bkBatch.buildGeometry(), voxelMat);
  bucketMesh.castShadow = true;
  bucketPivot.add(bucketMesh);
  group.add(bucketPivot);
  dynamicRefs.giantBucketPivot = bucketPivot;

  // 3 Spinning Voxel Water Wheels mounted on Castle front!
  for (let w = 0; w < 3; w++) {
    const wp = new THREE.Group();
    wp.position.set(kcx - 4 + w * 4, ky + 4.0 + (w % 2) * 2.0, kcz + 3.8);
    const wb = new VoxelBatcher(0.125);
    const wCol = [PALETTE.lemon, PALETTE.sakura, PALETTE.mint][w];
    wb.addSteppedRing(0, 0, 0, 1.0, 0.75, 0.25, PALETTE.whitePure, 'xy', { mat: MAT.SLIDE });
    for (let p = 0; p < 6; p++) {
      const ang = (p / 6) * Math.PI * 2;
      wb.addCenteredBox(Math.cos(ang) * 0.625, Math.sin(ang) * 0.625, 0, 0.375, 0.25, 0.375, wCol, { mat: MAT.SLIDE });
    }
    wp.add(new THREE.Mesh(wb.buildGeometry(), voxelMat));
    group.add(wp);
    dynamicRefs.waterWheels.push({ group: wp, speed: 2.2 + w * 0.5 });
  }

  // 3 Mushroom & Flower Rain Umbrellas (蘑菇/花朵喷淋伞)
  const mushSpecs = [
    { x: -124, z: 79, col: PALETTE.sakura, dots: PALETTE.whitePure },
    { x: -76, z: 79, col: PALETTE.lemon, dots: PALETTE.whitePure },
    { x: -75, z: 95, col: PALETTE.mint, dots: PALETTE.lemon },
  ];
  for (const ms of mushSpecs) {
    batch.addSteppedCylinder(ms.x, ky, ky + 2.75, ms.z, 0.4, PALETTE.whitePure, { mat: MAT.SLIDE });
    batch.addSteppedCylinder(ms.x, ky + 2.75, ky + 3.25, ms.z, 2.0, ms.col, { mat: MAT.SLIDE });
    batch.addSteppedCylinder(ms.x, ky + 3.25, ky + 3.75, ms.z, 1.35, ms.col, { mat: MAT.SLIDE });
    batch.addSteppedCylinder(ms.x, ky + 3.75, ky + 4.0, ms.z, 0.65, ms.dots, { mat: MAT.SLIDE });
    dynamicRefs.mushroomPositions.push(new THREE.Vector3(ms.x, ky + 2.75, ms.z));
  }

  // 3 Cute Voxel Animal Spouting Sculptures (Blue Whale, Pink Octopus, Yellow Duckling!)
  // Blue Whale at (-113, ky, 97)
  batch.addBox(-115, ky, 95.75, -111, ky + 1.75, 98.25, PALETTE.skyBlue, { mat: MAT.SLIDE });
  batch.addBox(-114.75, ky, 95.875, -111.25, ky + 0.5, 98.125, PALETTE.whitePure, { mat: MAT.SLIDE });
  batch.addBox(-116.25, ky + 0.75, 96.5, -115, ky + 2.0, 97.5, PALETTE.skyBlue, { mat: MAT.SLIDE });
  dynamicRefs.animalSpouts.push(new THREE.Vector3(-113, ky + 1.85, 97));
  // Pink Octopus at (-88, ky, 98)
  batch.addSteppedCylinder(-88, ky + 0.5, ky + 2.25, 98, 1.1, PALETTE.sakura, { mat: MAT.SLIDE });
  for (let t = 0; t < 6; t++) {
    const a = (t / 6) * Math.PI * 2;
    batch.addCenteredBox(-88 + Math.cos(a) * 1.45, ky + 0.4, 98 + Math.sin(a) * 1.45, 0.6, 0.5, 0.6, PALETTE.sakuraLight, { mat: MAT.SLIDE });
  }
  dynamicRefs.animalSpouts.push(new THREE.Vector3(-88, ky + 2.35, 98));
  // Yellow Duckling at (-114, ky, 76)
  batch.addBox(-115.25, ky, 75.0, -112.75, ky + 1.25, 77.0, PALETTE.lemon, { mat: MAT.SLIDE });
  batch.addBox(-113.5, ky + 1.25, 75.375, -112.25, ky + 2.25, 76.625, PALETTE.lemon, { mat: MAT.SLIDE });
  batch.addBox(-112.25, ky + 1.5, 75.625, -111.625, ky + 1.875, 76.375, PALETTE.coralOrange, { mat: MAT.SLIDE });
  dynamicRefs.animalSpouts.push(new THREE.Vector3(-111.6, ky + 1.75, 76));

  // Shaded Parent Pergolas & Benches bordering Entrance Plaza (x = -62, z = 76..100)
  for (const pz of [77, 87, 97]) {
    batch.addBox(-63.5, ky, pz - 3.0, -60.5, ky + 0.25, pz + 3.0, PALETTE.woodLight, { mat: MAT.WOOD });
    for (const dz of [-2.5, 2.5]) {
      batch.addBox(-63.25, ky + 0.25, pz + dz - 0.15, -63.0, ky + 3.0, pz + dz + 0.15, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addBox(-61.0, ky + 0.25, pz + dz - 0.15, -60.75, ky + 3.0, pz + dz + 0.15, PALETTE.whitePure, { mat: MAT.PAINT });
    }
    batch.addBox(-63.75, ky + 3.0, pz - 3.25, -60.25, ky + 3.375, pz + 3.25, PALETTE.skyLight, { mat: MAT.PAINT });
    batch.addBox(-62.5, ky + 0.25, pz - 2.0, -61.5, ky + 0.75, pz + 2.0, PALETTE.whiteWarm, { mat: MAT.WOOD });
  }

  // =========================================================================
  // 5. ACTIVITY POOL & ONSEN PROPS (Middle-Left, §9)
  // =========================================================================
  // Lily-Pad Crossing (浮板跳跳) across Activity Pool (x = -104..-78, z = +18..+28)
  const padGeo = new THREE.BoxGeometry(2.1, 0.32, 2.1);
  const padMat = new THREE.MeshLambertMaterial({ color: PALETTE.mint });
  for (let i = 0; i < 9; i++) {
    const px = -104 + i * 3.1;
    const pz = 22 + Math.sin(i * 1.1) * 3.2;
    const pm = new THREE.Mesh(padGeo, padMat);
    pm.position.set(px, -0.15, pz);
    pm.castShadow = true;
    group.add(pm);
    dynamicRefs.lilyPads.push({ mesh: pm, baseY: -0.15, phase: i * 0.85 });
  }
  // Overhead Climbing Rope Net Frame spanning Lily-Pad Crossing!
  for (const fx of [-106, -76]) {
    for (const fz of [18.5, 25.5]) {
      batch.addBox(fx - 0.25, 0.0, fz - 0.25, fx + 0.25, 4.75, fz + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
    }
    batch.addBox(fx - 0.25, 4.5, 18.5, fx + 0.25, 4.875, 25.5, PALETTE.skyBlue, { mat: MAT.METAL });
  }
  batch.addBox(-106, 4.5, 18.5, -76, 4.875, 18.875, PALETTE.skyBlue, { mat: MAT.METAL });
  batch.addBox(-106, 4.5, 25.125, -76, 4.875, 25.5, PALETTE.skyBlue, { mat: MAT.METAL });
  // Overhead rope net grid (0.125m micro-voxels!)
  for (let rx = -104; rx <= -78; rx += 2.0) {
    microBatch.addBox(rx, 4.375, 18.875, rx + 0.125, 4.5, 25.125, PALETTE.lemonLight, { mat: MAT.PAINT });
    // Hanging grab ropes down toward lily pads
    if (Math.abs(rx) % 4 === 0) {
      microBatch.addBox(rx, 2.25, 21.9, rx + 0.125, 4.375, 22.025, PALETTE.whitePure, { mat: MAT.PAINT });
    }
  }
  for (let rz = 20; rz <= 24; rz += 2.0) {
    microBatch.addBox(-105.5, 4.375, rz, -76.5, 4.5, rz + 0.125, PALETTE.lemonLight, { mat: MAT.PAINT });
  }

  // Overhanging Poolside Climbing Wall (攀岩跳水, x = -114, z = +8..+17, height 7.5m)
  for (let h = 0; h < 28; h++) {
    const overhang = Math.pow(h / 28, 1.5) * 2.25; // tilts out over the water!
    const wy = h * 0.25;
    batch.addBox(-115.25 + overhang, wy, 8.5, -113.5 + overhang, wy + 0.25, 16.5, h % 4 === 0 ? PALETTE.skyLight : PALETTE.whiteWarm, { mat: MAT.ROCK });
  }
  // Colorful 0.125m climbing handholds studded across overhanging face!
  const holdCols = [PALETTE.sakura, PALETTE.lemon, PALETTE.mint, PALETTE.skyBlue, PALETTE.coralOrange];
  const holdRng = createRNG(3312);
  for (let i = 0; i < 42; i++) {
    const hh = 0.75 + holdRng() * 6.0;
    const ov = Math.pow(hh / 7.0, 1.5) * 2.25;
    const hz = 9.0 + holdRng() * 7.0;
    microBatch.addCenteredBox(-113.4 + ov, hh, hz, 0.25, 0.25, 0.375, holdCols[i % holdCols.length], { mat: MAT.SLIDE });
  }

  // 2 Water Basketball Hoops on East edge of Activity Pool (x = -68, z = +10 & +34)
  for (const hz of [10, 34]) {
    batch.addBox(-67.75, 0.0, hz - 0.25, -67.25, 3.0, hz + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
    batch.addBox(-69.0, 2.5, hz - 0.125, -67.5, 2.75, hz + 0.125, PALETTE.whitePure, { mat: MAT.METAL });
    // Backboard with sky-blue trim
    batch.addBox(-69.125, 2.25, hz - 1.125, -68.875, 3.75, hz + 1.125, PALETTE.whitePure, { mat: MAT.PAINT });
    microBatch.addBox(-69.25, 2.5, hz - 0.625, -69.125, 3.375, hz + 0.625, PALETTE.skyBlue, { mat: MAT.PAINT });
    // Orange hoop rim
    microBatch.addSteppedRing(-69.75, 2.5, hz, 0.5, 0.35, 0.125, PALETTE.coralOrange, 'xz', { mat: MAT.METAL });
  }

  // Onsen Loungers & First-Aid / Hydration Stations (§9)
  for (let i = 0; i < 4; i++) {
    batch.addBox(-74.5, 0.25, -28 + i * 3.5, -71.5, 0.625, -26.5 + i * 3.5, PALETTE.woodMid, { mat: MAT.WOOD });
    batch.addBox(-74.5, 0.625, -28 + i * 3.5, -73.75, 1.0, -26.5 + i * 3.5, PALETTE.whitePure, { mat: MAT.PAINT });
  }
  // First-Aid Station (急救站) near Activity Pool south deck (-60, 0, 44)
  batch.addBox(-63, 0.0, 43, -57, 3.25, 47, PALETTE.whitePure, { mat: MAT.PAINT });
  batch.addBox(-63.25, 3.25, 42.75, -56.75, 3.75, 47.25, PALETTE.skyBlue, { mat: MAT.PAINT });
  // Red/sakura medical cross emblem
  microBatch.addBox(-60.25, 1.5, 47.0, -59.75, 2.75, 47.125, PALETTE.sakuraDeep, { mat: MAT.PAINT });
  microBatch.addBox(-60.625, 1.875, 47.0, -59.375, 2.375, 47.125, PALETTE.sakuraDeep, { mat: MAT.PAINT });

  // =========================================================================
  // 6. DINING STREET: 6 THEMED SHOPS, ROOFTOP GIANT PROPS, TERRACE & ICE CREAM TRUCK (§10)
  // =========================================================================
  const dy = 2.0;
  const shopSpecs = [
    { x: 66, z: 102, col: PALETTE.sakura, code: 'D01', title: '冰淇淋屋', prop: 'icecream' },
    { x: 80, z: 102, col: PALETTE.skyBlue, code: 'D02', title: '晴空刨冰', prop: 'shavedice' },
    { x: 94, z: 102, col: PALETTE.lemon, code: 'D03', title: '鲜榨果汁', prop: 'juice' },
    { x: 108, z: 102, col: PALETTE.coralOrange, code: 'D04', title: '夏日汉堡', prop: 'burger' },
    { x: 122, z: 102, col: PALETTE.mint, code: 'D05', title: '海风烧烤', prop: 'bbq' },
    { x: 112, z: 75, col: PALETTE.lavender, code: 'D06', title: '晴空纪念品', prop: 'souvenir', faceSouth: true },
  ];

  for (const sh of shopSpecs) {
    const faceDir = sh.faceSouth ? 1 : -1; // -1 faces -Z toward dining street, +1 faces +Z
    // Clean white shop box with colorful roof cornice
    batch.addBox(sh.x - 5.25, dy, sh.z - 4.0, sh.x + 5.25, dy + 4.5, sh.z + 4.0, PALETTE.whiteWarm, { mat: MAT.PAINT });
    batch.addBox(sh.x - 5.5, dy + 4.5, sh.z - 4.25, sh.x + 5.5, dy + 5.25, sh.z + 4.25, sh.col, { mat: MAT.PAINT });
    // Striped café awning & serving counter on street-facing side!
    const frontZ = sh.z + faceDir * 4.0;
    batch.addBox(sh.x - 4.0, dy + 1.0, frontZ - 0.25, sh.x + 4.0, dy + 1.375, frontZ + faceDir * 0.75, PALETTE.woodLight, { mat: MAT.WOOD });
    for (let sx = -4.5; sx < 4.5; sx += 1.0) {
      const aCol = (Math.floor(sx + 5) % 2 === 0) ? sh.col : PALETTE.whitePure;
      batch.addBox(sh.x + sx, dy + 3.25, frontZ, sh.x + sx + 1.0, dy + 3.625, frontZ + faceDir * 2.0, aCol, { mat: MAT.PAINT });
    }
    // Crisp shop signboard
    const sTex = createRideBadgeTexture(sh.code, sh.title, '#' + sh.col.toString(16).padStart(6, '0'));
    const sMesh = createSignMesh(sTex, 5.2, 1.9);
    sMesh.position.set(sh.x, dy + 4.55, frontZ + faceDir * 0.35);
    if (faceDir < 0) sMesh.rotation.y = Math.PI;
    group.add(sMesh);

    // Oversized Exaggerated Voxel Rooftop Prop Sculpture!
    const ry = dy + 5.25;
    if (sh.prop === 'icecream') {
      // Giant triple-scoop voxel ice cream cone!
      for (let h = 0; h < 8; h++) {
        const r = 0.25 + h * 0.14;
        batch.addSteppedCylinder(sh.x, ry + h * 0.25, ry + (h + 1) * 0.25, sh.z, r, PALETTE.woodLight, { mat: MAT.WOOD });
      }
      batch.addSteppedCylinder(sh.x - 0.5, ry + 2.0, ry + 3.5, sh.z, 1.2, PALETTE.sakura, { mat: MAT.SLIDE });
      batch.addSteppedCylinder(sh.x + 0.6, ry + 2.25, ry + 3.75, sh.z, 1.1, PALETTE.mint, { mat: MAT.SLIDE });
      batch.addSteppedCylinder(sh.x, ry + 3.25, ry + 4.6, sh.z, 1.0, PALETTE.lemonLight, { mat: MAT.SLIDE });
    } else if (sh.prop === 'shavedice') {
      // Giant blue & white shaved ice bowl with spoon!
      batch.addSteppedCylinder(sh.x, ry, ry + 1.0, sh.z, 1.8, PALETTE.whitePure, { mat: MAT.TILE });
      batch.addSteppedCylinder(sh.x, ry + 1.0, ry + 2.25, sh.z, 1.6, PALETTE.skyLight, { mat: MAT.SLIDE });
      batch.addSteppedCylinder(sh.x, ry + 2.25, ry + 3.25, sh.z, 1.0, PALETTE.whitePure, { mat: MAT.SLIDE });
      batch.addSteppedBeam([sh.x + 0.4, ry + 2.2, sh.z], [sh.x + 1.8, ry + 4.2, sh.z], 0.2, PALETTE.lemon, { mat: MAT.SLIDE });
    } else if (sh.prop === 'juice') {
      // Giant yellow tropical drink cup with angled pink straw!
      batch.addSteppedCylinder(sh.x, ry, ry + 3.0, sh.z, 1.35, PALETTE.lemon, { mat: MAT.SLIDE });
      batch.addSteppedCylinder(sh.x, ry + 3.0, ry + 3.5, sh.z, 1.5, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addSteppedBeam([sh.x, ry + 3.25, sh.z], [sh.x + 1.25, ry + 5.25, sh.z], 0.2, PALETTE.sakura, { mat: MAT.SLIDE });
    } else if (sh.prop === 'burger') {
      // Giant layered voxel cheeseburger!
      batch.addSteppedCylinder(sh.x, ry, ry + 0.75, sh.z, 1.85, PALETTE.woodLight, { mat: MAT.PAINT });
      batch.addSteppedCylinder(sh.x, ry + 0.75, ry + 1.35, sh.z, 1.95, PALETTE.woodDark, { mat: MAT.PAINT });
      batch.addBox(sh.x - 1.9, ry + 1.35, sh.z - 1.9, sh.x + 1.9, ry + 1.6, sh.z + 1.9, PALETTE.lemon, { mat: MAT.PAINT });
      batch.addSteppedCylinder(sh.x, ry + 1.6, ry + 2.0, sh.z, 1.9, PALETTE.grassBright, { mat: MAT.FOLIAGE });
      batch.addSteppedCylinder(sh.x, ry + 2.0, ry + 3.0, sh.z, 1.75, PALETTE.coralOrange, { mat: MAT.PAINT });
    } else if (sh.prop === 'bbq') {
      // Giant colorful BBQ skewer!
      batch.addBox(sh.x - 2.75, ry + 1.5, sh.z - 0.125, sh.x + 2.75, ry + 1.75, sh.z + 0.125, PALETTE.metalChrome, { mat: MAT.METAL });
      batch.addCenteredBox(sh.x - 1.5, ry + 1.625, sh.z, 1.0, 1.0, 1.0, PALETTE.coralOrange, { mat: MAT.PAINT });
      batch.addCenteredBox(sh.x, ry + 1.625, sh.z, 1.0, 1.0, 1.0, PALETTE.lemon, { mat: MAT.PAINT });
      batch.addCenteredBox(sh.x + 1.5, ry + 1.625, sh.z, 1.0, 1.0, 1.0, PALETTE.sakura, { mat: MAT.PAINT });
      batch.addBox(sh.x - 2.5, ry, sh.z - 0.25, sh.x - 2.25, ry + 1.5, sh.z + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
      batch.addBox(sh.x + 2.25, ry, sh.z - 0.25, sh.x + 2.5, ry + 1.5, sh.z + 0.25, PALETTE.whitePure, { mat: MAT.METAL });
    } else {
      // Souvenir shop giant beach ball!
      batch.addSteppedCylinder(sh.x, ry + 0.25, ry + 3.25, sh.z, 1.65, PALETTE.skyBlue, { mat: MAT.SLIDE });
      batch.addBox(sh.x - 0.5, ry + 0.25, sh.z - 1.7, sh.x + 0.5, ry + 3.25, sh.z + 1.7, PALETTE.lemon, { mat: MAT.SLIDE });
      batch.addBox(sh.x - 1.7, ry + 0.25, sh.z - 0.5, sh.x + 1.7, ry + 3.25, sh.z + 0.5, PALETTE.whitePure, { mat: MAT.SLIDE });
    }
  }

  // Overlook Dining Terrace Tables & Pastel Parasols (x = +62..+92, z = +68..+78)
  let tIdx = 0;
  for (const tx of [64, 73, 82, 91]) {
    for (const tz of [70, 76.5]) {
      batch.addBox(tx - 0.125, dy + 0.25, tz - 0.125, tx + 0.125, dy + 3.0, tz + 0.125, PALETTE.whitePure, { mat: MAT.METAL });
      batch.addSteppedCylinder(tx, dy + 1.0, dy + 1.25, tz, 0.9, PALETTE.whiteWarm, { mat: MAT.PAINT });
      batch.addSteppedCylinder(tx, dy + 2.75, dy + 3.125, tz, 1.75, umbCols[tIdx++ % 4], { mat: MAT.PAINT });
      for (const cx of [-1.25, 1.25]) {
        batch.addBox(tx + cx - 0.35, dy + 0.25, tz - 0.35, tx + cx + 0.35, dy + 0.85, tz + 0.35, PALETTE.skyLight, { mat: MAT.PAINT });
      }
    }
  }

  // Parked Cute Mint-White Voxel Ice Cream Truck (x = +134, z = +88, §10)
  const vx = 135, vz = 89;
  batch.addBox(vx - 3.25, dy + 0.5, vz - 1.5, vx + 3.25, dy + 3.25, vz + 1.5, PALETTE.whitePure, { mat: MAT.PAINT });
  batch.addBox(vx - 3.35, dy + 0.5, vz - 1.6, vx + 3.35, dy + 1.6, vz + 1.6, PALETTE.mint, { mat: MAT.PAINT });
  batch.addBox(vx - 1.75, dy + 1.75, vz - 1.65, vx + 1.0, dy + 2.75, vz - 1.5, PALETTE.glassTint, { mat: MAT.TILE });
  batch.addBox(vx + 2.0, dy + 1.75, vz - 1.25, vx + 3.35, dy + 2.75, vz + 1.25, PALETTE.glassTint, { mat: MAT.TILE });
  // Wheels
  for (const wx of [vx - 2.0, vx + 2.0]) {
    for (const wz of [vz - 1.5, vz + 1.5]) {
      batch.addCenteredBox(wx, dy + 0.45, wz, 0.85, 0.85, 0.35, PALETTE.rockDark, { mat: MAT.ROCK });
    }
  }
  // Rooftop miniature voxel ice cream cone on van!
  batch.addSteppedCylinder(vx - 0.5, dy + 3.25, dy + 4.25, vz, 0.45, PALETTE.woodLight, { mat: MAT.WOOD });
  batch.addSteppedCylinder(vx - 0.5, dy + 4.25, dy + 5.1, vz, 0.75, PALETTE.sakura, { mat: MAT.SLIDE });

  // =========================================================================
  // 7. ZONE PROJECT SIGNBOARDS (Unified Graphic Design across Park, §13)
  // =========================================================================
  const zoneSigns = [
    { x: -12, y: 2.0, z: 48.5, code: 'W01', title: '超级造浪池', col: '#1ea7f5', rotY: 0 },
    { x: -58, y: 1.8, z: 68.0, code: 'L01', title: '环园漂流河', col: '#26b4ff', rotY: 0 },
    { x: -66, y: 2.5, z: 86.0, code: 'K01', title: '儿童戏水城堡', col: '#ff7da6', rotY: Math.PI * 0.5 },
    { x: -67, y: 1.8, z: 38.0, code: 'A01', title: '活力活动池', col: '#3ce0ad', rotY: Math.PI * 0.2 },
    { x: -72, y: 1.8, z: -5.0, code: 'O01', title: '温泉休闲池', col: '#1dbf92', rotY: 0 },
    { x: 75, y: 1.8, z: 36.0, code: 'F01', title: '冲浪模拟器', col: '#ff9a4d', rotY: -Math.PI * 0.15 },
    { x: 58, y: 3.6, z: 86.0, code: 'D00', title: '晴空餐饮街', col: '#ffc626', rotY: -Math.PI * 0.5 },
  ];
  for (const zs of zoneSigns) {
    batch.addBox(zs.x - 0.15, zs.y - 1.8, zs.z - 0.15, zs.x + 0.15, zs.y + 0.7, zs.z + 0.15, PALETTE.whitePure, { mat: MAT.METAL });
    const sm = createSignMesh(createRideBadgeTexture(zs.code, zs.title, zs.col), 4.0, 1.5);
    sm.position.set(zs.x, zs.y + 0.5, zs.z);
    sm.rotation.y = zs.rotY;
    group.add(sm);
  }

  // =========================================================================
  // 8. LUSH TROPICAL VOXEL VEGETATION (Coconut Palms, Bushes, Ferns, Flowers, §11)
  // =========================================================================
  // Reusable voxel palm crown geometry (crisp stepped-voxel fronds built with VoxelBatcher for fast 60fps instancing!)
  const palmCrownBatch = new VoxelBatcher(0.25);
  palmCrownBatch.addCenteredBox(0, 0.35, 0, 1.0, 0.75, 1.0, PALETTE.palmLight, { mat: MAT.FOLIAGE });
  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // 4 stepped voxel leaf clusters arching gracefully outward per frond
    const segs = [
      { d: 0.9, y: 0.75, w: 0.85, h: 0.35, col: PALETTE.palmLight },
      { d: 1.8, y: 1.0, w: 1.0, h: 0.35, col: PALETTE.palmLight },
      { d: 2.7, y: 0.75, w: 0.85, h: 0.35, col: PALETTE.palmMid },
      { d: 3.4, y: 0.15, w: 0.65, h: 0.35, col: PALETTE.palmDeep },
    ];
    for (const seg of segs) {
      palmCrownBatch.addCenteredBox(ca * seg.d, seg.y, sa * seg.d, seg.w, seg.h, seg.w, seg.col, { mat: MAT.FOLIAGE });
    }
  }
  // Coconuts tucked under the crown!
  palmCrownBatch.addCenteredBox(0.35, -0.25, 0.25, 0.35, 0.35, 0.35, PALETTE.woodDark, { mat: MAT.WOOD });
  palmCrownBatch.addCenteredBox(-0.35, -0.25, 0.25, 0.35, 0.35, 0.35, PALETTE.woodDark, { mat: MAT.WOOD });
  palmCrownBatch.addCenteredBox(0.0, -0.25, -0.35, 0.35, 0.35, 0.35, PALETTE.woodDark, { mat: MAT.WOOD });
  const palmCrownGeo = palmCrownBatch.buildGeometry();

  // Collect palm tree placements across entire park (beach, plaza, lazy river shade, perimeter grove, mountain slopes!)
  const palmRng = createRNG(9079);
  const palmPositions = [];

  // Plaza framing palms
  for (const px of [-24, -18, 18, 24]) {
    palmPositions.push({ x: px, y: 2.5, z: 102, h: 9.5 + palmRng() * 2.5, leanX: px < 0 ? 0.8 : -0.8, leanZ: 0.4 });
    palmPositions.push({ x: px, y: 2.5, z: 74, h: 8.5 + palmRng() * 2.5, leanX: px < 0 ? 0.6 : -0.6, leanZ: -0.5 });
  }
  // Beach & Wave Pool palm accents
  for (const bx of [-53, -44, 44, 53]) {
    palmPositions.push({ x: bx, y: 0.5, z: 46, h: 9.0 + palmRng() * 3.0, leanX: bx < 0 ? 1.1 : -1.1, leanZ: -0.6 });
  }
  // Lazy River tropical shaded banks (East & West stretches, §6)
  for (let rz = -34; rz <= 46; rz += 12) {
    palmPositions.push({ x: -140, y: 0.0, z: rz, h: 8.0 + palmRng() * 3.5, leanX: 1.2, leanZ: (palmRng() - 0.5) });
    palmPositions.push({ x: 140, y: 0.0, z: rz, h: 8.0 + palmRng() * 3.5, leanX: -1.2, leanZ: (palmRng() - 0.5) });
  }
  // Outer Perimeter Coconut Grove (§11 "乐园外沿是一圈椰林")
  for (let gx = -162; gx <= 162; gx += 16) {
    palmPositions.push({ x: gx, y: 0.0, z: -115, h: 8.5 + palmRng() * 3.5, leanX: (palmRng() - 0.5) * 1.4, leanZ: 1.0 });
    if (Math.abs(gx) > 48) {
      palmPositions.push({ x: gx, y: 0.0, z: 115, h: 8.0 + palmRng() * 3.0, leanX: (palmRng() - 0.5) * 1.2, leanZ: -0.9 });
    }
  }
  for (let gz = -104; gz <= 104; gz += 16) {
    palmPositions.push({ x: -162, y: 0.0, z: gz, h: 8.5 + palmRng() * 3.5, leanX: 1.1, leanZ: (palmRng() - 0.5) * 1.2 });
    palmPositions.push({ x: 162, y: 0.0, z: gz, h: 8.5 + palmRng() * 3.5, leanX: -1.1, leanZ: (palmRng() - 0.5) * 1.2 });
  }
  // Zone-divider palms (Onsen privacy, Kids edge, Dining Street edge, Mountain lower terraces)
  const extraPalms = [
    [-116, 0, -28], [-116, 0, -10], [-65, 0, -24], [-65, 0, -8],
    [-140, 1, 76], [-140, 1, 96], [142, 2, 74], [142, 2, 98],
    [-50, 0, -49], [50, 0, -49], [-128, 0, -49], [128, 0, -49],
    [-46, getMountainHeight(-46, -86), -86], [46, getMountainHeight(46, -86), -86],
    [-122, getMountainHeight(-122, -96), -96], [122, getMountainHeight(122, -96), -96],
    [-20, getMountainHeight(-20, -104), -104], [20, getMountainHeight(20, -104), -104],
  ];
  for (const ep of extraPalms) {
    palmPositions.push({ x: ep[0], y: ep[1], z: ep[2], h: 7.5 + palmRng() * 3.0, leanX: (palmRng() - 0.5) * 1.4, leanZ: (palmRng() - 0.5) * 1.4 });
  }

  // Emit curved stepped-voxel palm trunks into batch & create instanced swaying palm crowns!
  const crownInst = new THREE.InstancedMesh(palmCrownGeo, voxelMat, palmPositions.length);
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < palmPositions.length; i++) {
    const p = palmPositions[i];
    const segs = Math.max(6, Math.round(p.h / 0.85));
    let topX = p.x, topY = p.y, topZ = p.z;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const curve = t * t;
      const sx = p.x + p.leanX * curve;
      const sy = p.y + t * p.h;
      const sz = p.z + p.leanZ * curve;
      const thick = s < 2 ? 0.65 : 0.5;
      batch.addCenteredBox(sx, sy + 0.4, sz, thick, 0.9, thick, s % 2 === 0 ? PALETTE.trunkLight : PALETTE.trunkDark, { mat: MAT.WOOD });
      topX = sx;
      topY = sy + 0.9;
      topZ = sz;
    }
    const rotY = palmRng() * Math.PI * 2;
    const sc = 0.85 + palmRng() * 0.38;
    dummy.position.set(topX, topY, topZ);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
    dynamicRefs.palmCrowns.push({
      index: i,
      pos: new THREE.Vector3(topX, topY, topZ),
      rotY,
      scale: sc,
      phase: i * 0.71,
    });
  }
  crownInst.instanceMatrix.needsUpdate = true;
  group.add(crownInst);
  dynamicRefs.palmCrownInst = crownInst;

  // Lush Tropical Shrubs, Ferns & Flowering Bushes on mountain slopes, river banks, & borders
  const bushRng = createRNG(6011);
  const bushCols = [PALETTE.grassBright, PALETTE.palmLight, PALETTE.palmMid, PALETTE.grassLush];
  const blossomCols = [PALETTE.flowerPink, PALETTE.flowerYellow, PALETTE.flowerWhite];
  for (let i = 0; i < 135; i++) {
    let bx, by, bz;
    if (i < 65) {
      // Slide mountain terraces & cliffs
      bx = (bushRng() - 0.5) * 280;
      bz = -112 + bushRng() * 52;
      by = getMountainHeight(bx, bz);
      if (by < 1.0) continue;
      // Keep clear of tower summit footprints
      if (Math.hypot(bx, bz + 84) < 12 || Math.hypot(bx + 92, bz + 86) < 10 || Math.hypot(bx - 92, bz + 86) < 10) continue;
    } else if (i < 105) {
      // River outer banks & perimeter lawns
      const side = i % 4;
      if (side === 0) { bx = -146 - bushRng() * 14; bz = -44 + bushRng() * 110; }
      else if (side === 1) { bx = 146 + bushRng() * 14; bz = -44 + bushRng() * 110; }
      else if (side === 2) { bx = -124 + bushRng() * 10; bz = -34 + bushRng() * 76; }
      else { bx = 114 + bushRng() * 10; bz = -34 + bushRng() * 76; }
      by = 0.0;
    } else {
      // Onsen privacy hedges & zone dividers
      bx = -116 + bushRng() * 50;
      bz = -35 + bushRng() * 8;
      by = 0.25;
    }
    const r = 0.85 + bushRng() * 1.1;
    const bh = 0.75 + bushRng() * 1.0;
    const col = bushCols[i % bushCols.length];
    batch.addSteppedCylinder(bx, by, by + bh, bz, r, col, { mat: MAT.FOLIAGE });
    batch.addSteppedCylinder(bx + 0.25, by + bh, by + bh + 0.5, bz - 0.25, r * 0.65, PALETTE.palmLight, { mat: MAT.FOLIAGE });
    if (i % 3 === 0) {
      microBatch.addCenteredBox(bx + 0.3, by + bh + 0.55, bz + 0.2, 0.375, 0.375, 0.375, blossomCols[i % 3], { mat: MAT.FOLIAGE });
      microBatch.addCenteredBox(bx - 0.4, by + bh + 0.3, bz - 0.3, 0.375, 0.375, 0.375, blossomCols[(i + 1) % 3], { mat: MAT.FOLIAGE });
    }
  }

  // Finalize static batched meshes for Front & Mid Zones
  const mainMesh = new THREE.Mesh(batch.buildGeometry(), voxelMat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  const microMesh = new THREE.Mesh(microBatch.buildGeometry(), voxelMat);
  microMesh.castShadow = true;
  microMesh.receiveShadow = true;
  group.add(microMesh);

  const emissiveMat = createAnimeVoxelMaterial({ emissiveBoost: 0.78 });
  const emissiveMesh = new THREE.Mesh(emissiveBatch.buildGeometry(), emissiveMat);
  group.add(emissiveMesh);

  return { group, dynamicRefs };
}
