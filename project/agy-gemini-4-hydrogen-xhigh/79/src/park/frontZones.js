import * as THREE from 'three';
import { PAL } from '../voxel/palette.js';
import { VoxelSpace } from '../voxel/VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from '../voxel/materials.js';
import {
  addVoxelPalmTree,
  addVoxelFoliageCluster,
  addVoxelUmbrellaSet,
} from '../voxel/prefabs.js';
import {
  createSignboardMesh,
  createParkMapTexture,
  createSignTexture,
  stampSkylineRingEmblem,
} from './signage.js';
import { getMasterEvents } from './events.js';

export function buildFrontZones(scene, materialSet, waterSystem, palmCrownAnchors) {
  const vs = new VoxelSpace(0.25);
  const vsDetail = new VoxelSpace(0.125); // 0.125m detail voxels: turnstiles, railings, shop signs, props
  const group = new THREE.Group();
  group.name = 'front-zones';
  scene.add(group);

  const registerPalm = (cx, y, cz, h, lx, lz, seed) => {
    const tip = addVoxelPalmTree(vs, cx, y, cz, h, lx, lz, seed);
    palmCrownAnchors.push({ x: tip.topX, y: tip.topY, z: tip.topZ, seed, scale: 0.9 + (seed % 3) * 0.12 });
  };

  // =========================================================================
  // 1. ENTRANCE MAIN GATE & PLAZA (Front-Center: x in [-54, +54], z in [+66, +116], y=1.5)
  // =========================================================================
  // Main Gate Archway at z = +112
  for (const sx of [-18, -8, 8, 18]) {
    vs.fillBox(sx - 1.5, 1.5, 110.5, sx + 1.5, 10.5, 113.5, PAL.WHITE_WARM);
    vs.fillBox(sx - 1.75, 1.5, 110.25, sx + 1.75, 3.0, 113.75, PAL.SKY_BRIGHT);
  }
  // Curved stepped sky-blue canopy roof spanning across the gate
  vs.fillBox(-22, 10.5, 109.5, 22, 11.75, 114.5, PAL.WHITE_WARM);
  for (let i = 0; i < 6; i++) {
    const span = 23 - i * 2.2;
    const h = 11.75 + i * 0.5;
    vs.fillBox(-span, h, 109.75 + i * 0.25, span, h + 0.5, 114.25 - i * 0.25, i % 2 === 0 ? PAL.SKY_BRIGHT : PAL.SKY_CYAN);
  }
  // Iconic circular ring emblem above gate center
  stampSkylineRingEmblem(vs, 0, 15.5, 112.0, 3.2, 'z');

  // Gate Title Signboard ("晴空水上乐园")
  const gateTex = createSignTexture({
    code: 'SKY',
    title: '晴空水上乐园',
    subtitle: 'SKYLINE WATERPARK · WELCOME',
    accent: '#0ea5e9',
    icon: 'wave',
    width: 1024,
    height: 256,
  });
  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 3.6),
    new THREE.MeshBasicMaterial({ map: gateTex, transparent: true })
  );
  gateSign.position.set(0, 9.2, 114.6);
  group.add(gateSign);
  const gateSignBack = gateSign.clone();
  gateSignBack.position.z = 109.4;
  gateSignBack.rotation.y = Math.PI;
  group.add(gateSignBack);

  // Ticket Booths flanking gate (x = -13 and +13)
  for (const bx of [-13, 13]) {
    vs.fillBox(bx - 3.5, 1.5, 110.5, bx + 3.5, 5.25, 113.5, PAL.WHITE_WARM);
    vs.fillBox(bx - 3.0, 3.0, 110.25, bx + 3.0, 4.5, 113.75, PAL.GLASS_WINDOW);
    vs.fillBox(bx - 4.0, 5.25, 110.0, bx + 4.0, 6.0, 114.0, PAL.YELLOW_LEMON);
  }
  // Detail 0.125m voxel turnstiles across gate opening (x in [-6.5, +6.5])
  for (let tx = -5.5; tx <= 5.5; tx += 2.2) {
    vsDetail.fillBox(tx - 0.125, 1.5, 111.0, tx + 0.125, 2.5, 113.0, PAL.METAL_WHITE);
    vsDetail.fillBox(tx + 0.125, 2.125, 111.875, tx + 1.375, 2.25, 112.125, PAL.SKY_BRIGHT);
  }

  // Two 2-Story Service Buildings flanking Plaza
  // West: Changing Rooms & Lockers (x in [-48, -28], z in [82, 104])
  vs.fillBox(-48, 1.5, 82, -28, 9.5, 104, PAL.WHITE_WARM);
  vs.fillBox(-48.5, 5.25, 81.5, -27.5, 5.75, 104.5, PAL.SKY_BRIGHT);
  vs.fillBox(-48.5, 9.5, 81.5, -27.5, 10.25, 104.5, PAL.SKY_CYAN);
  vs.fillBox(-46, 2.5, 81.75, -30, 4.75, 104.25, PAL.GLASS_WINDOW); // lower glass windows
  vs.fillBox(-46, 6.5, 81.75, -30, 8.75, 104.25, PAL.GLASS_WINDOW); // upper glass windows
  // Sun louvers on service facade
  for (let lx = -45; lx <= -31; lx += 2.0) {
    vsDetail.fillBox(lx, 2.25, 81.375, lx + 0.25, 9.25, 81.75, PAL.WHITE_TRIM);
    vsDetail.fillBox(lx, 2.25, 104.25, lx + 0.25, 9.25, 104.625, PAL.WHITE_TRIM);
  }
  // Rooftop giant voxel locker-key emblem
  vs.fillBox(-42, 10.25, 91, -34, 13.5, 95, PAL.YELLOW_LEMON);
  group.add(createSignboardMesh(vs, -27, 4.8, 93, 4.6, 2.2, {
    code: '01',
    title: '更衣室 · 储物柜',
    subtitle: 'LOCKERS & SHOWERS',
    accent: '#22b8cf',
    icon: 'arch',
  }, Math.PI * 0.5));

  // East: Visitor Center & Tube Rental (x in [28, 48], z in [82, 104])
  vs.fillBox(28, 1.5, 82, 48, 9.5, 104, PAL.WHITE_WARM);
  vs.fillBox(27.5, 5.25, 81.5, 48.5, 5.75, 104.5, PAL.YELLOW_LEMON);
  vs.fillBox(27.5, 9.5, 81.5, 48.5, 10.25, 104.5, PAL.SKY_BRIGHT);
  vs.fillBox(30, 2.5, 81.75, 46, 4.75, 104.25, PAL.GLASS_WINDOW);
  vs.fillBox(30, 6.5, 81.75, 46, 8.75, 104.25, PAL.GLASS_WINDOW);
  // Rooftop giant voxel swim-ring emblem
  vs.fillCylinder(38, 10.25, 93, 3.0, 1.25, PAL.PINK_CORAL, true, 1.4);
  // Exterior stacked tube rental rack
  for (let row = 0; row < 3; row++) {
    vsDetail.fillBox(26.5, 1.5 + row * 1.125, 86, 27.75, 2.0 + row * 1.125, 98, row === 0 ? PAL.SLIDE_YELLOW : (row === 1 ? PAL.SLIDE_PINK : PAL.SLIDE_SKY));
  }
  group.add(createSignboardMesh(vs, 27, 4.8, 93, 4.6, 2.2, {
    code: '02',
    title: '游客中心 · 泳圈租借',
    subtitle: 'VISITOR CENTER & TUBES',
    accent: '#facc15',
    icon: 'ring',
  }, -Math.PI * 0.5));

  // Large Park Map Display Board in Plaza (x = +19, z = +98)
  const mapGroup = new THREE.Group();
  mapGroup.position.set(19, 4.0, 98);
  mapGroup.rotation.y = -0.35;
  const mapBoard = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 5.0, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xfafbfd, roughness: 0.4 })
  );
  mapBoard.castShadow = true;
  mapGroup.add(mapBoard);
  const mapFace = new THREE.Mesh(
    new THREE.PlaneGeometry(6.3, 4.6),
    new THREE.MeshBasicMaterial({ map: createParkMapTexture() })
  );
  mapFace.position.z = 0.20;
  mapGroup.add(mapFace);
  // Twin posts
  for (const px of [-2.4, 2.4]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 2.8, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
    );
    post.position.set(px, -3.2, 0);
    mapGroup.add(post);
  }
  group.add(mapGroup);

  // Central Plaza Ground Fountain Sculpture & Choreographed Show Emitters (0, 1.5, +88)
  vs.fillCylinder(0, 1.5, 88, 7.5, 0.5, PAL.TILE_WHITE, true, 7.0);
  vs.fillCylinder(0, 0.75, 88, 2.2, 1.5, PAL.WHITE_WARM);
  vs.fillCylinder(0, 2.25, 88, 1.0, 0.75, PAL.SKY_BRIGHT);
  // Fountain Show emitters (center spire + inner ring + outer ring)
  waterSystem.addParticleEmitter({
    origin: [0, 3.0, 88],
    vel: [0, 12.2, 0],
    spread: [0.45, 0.9, 0.45],
    gravity: -11.0,
    count: 55,
    life: 1.9,
    size: 0.20,
    mode: 'fountain',
    fountainGroup: 0,
  });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    waterSystem.addParticleEmitter({
      origin: [Math.cos(a) * 3.8, 1.65, 88 + Math.sin(a) * 3.8],
      vel: [-Math.cos(a) * 1.4, 8.2, -Math.sin(a) * 1.4],
      spread: [0.22, 0.4, 0.22],
      gravity: -11.0,
      count: 14,
      life: 1.35,
      size: 0.15,
      mode: 'fountain',
      fountainGroup: 1,
    });
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    waterSystem.addParticleEmitter({
      origin: [Math.cos(a) * 6.0, 1.65, 88 + Math.sin(a) * 6.0],
      vel: [-Math.cos(a) * 2.1, 6.2, -Math.sin(a) * 2.1],
      spread: [0.18, 0.3, 0.18],
      gravity: -11.0,
      count: 10,
      life: 1.15,
      size: 0.14,
      mode: 'fountain',
      fountainGroup: 2,
    });
  }

  // Plaza Flower Planters, Benches & Palm Trees
  for (const [fx, fz] of [[-18, 96], [18, 76], [-18, 76], [24, 104], [-24, 104]]) {
    vs.fillBox(fx - 2.25, 1.5, fz - 1.5, fx + 2.25, 2.25, fz + 1.5, PAL.WHITE_WARM);
    addVoxelFoliageCluster(vs, fx, 2.25, fz, 1.8, 0.85, 1.1, Math.abs(fx + fz), true);
  }
  for (const [bx, bz] of [[-12, 88], [12, 88], [0, 74], [0, 102]]) {
    vsDetail.fillBox(bx - 1.75, 1.5, bz - 0.5, bx + 1.75, 2.0, bz + 0.5, PAL.WOOD_LIGHT);
  }
  for (const [px, pz, s] of [[-24, 72, 1], [24, 72, 2], [-50, 74, 3], [50, 74, 4], [-50, 108, 5], [50, 108, 6]]) {
    registerPalm(px, 1.5, pz, 8.5, px > 0 ? 0.5 : -0.5, 0.3, s);
  }

  // =========================================================================
  // 2. KIDS WATER CASTLE & TIPPING BUCKET (Front-Left: center (-104, +86))
  // =========================================================================
  const cx = -104, cz = 86;
  // Multi-level colorful play decks (4-5 stacked tiers up to y = 13m)
  const decks = [
    { x0: cx - 10, z0: cz - 8, x1: cx + 10, z1: cz + 8, y: 3.5, pal: PAL.SKY_BRIGHT },
    { x0: cx - 8, z0: cz - 6, x1: cx + 8, z1: cz + 6, y: 6.0, pal: PAL.YELLOW_LEMON },
    { x0: cx - 5, z0: cz - 5, x1: cx + 5, z1: cz + 5, y: 8.5, pal: PAL.MINT_BRIGHT },
    { x0: cx - 3, z0: cz - 3, x1: cx + 3, z1: cz + 3, y: 11.0, pal: PAL.PINK_SAKURA },
  ];
  // Supporting colorful structural columns
  for (const px of [cx - 9, cx - 4, cx + 4, cx + 9]) {
    for (const pz of [cz - 7, cz, cz + 7]) {
      const topH = Math.abs(px - cx) < 5 && Math.abs(pz - cz) < 5 ? 14.0 : (Math.abs(px - cx) < 8 ? 8.5 : 6.0);
      vs.fillBox(px - 0.375, 0.25, pz - 0.375, px + 0.375, topH, pz + 0.375, PAL.WHITE_WARM);
    }
  }
  for (const d of decks) {
    vs.fillBox(d.x0, d.y, d.z0, d.x1, d.y + 0.5, d.z1, d.pal);
    // Detail 0.125m safety railings around every castle deck
    vsDetail.fillBox(d.x0, d.y + 0.5, d.z0, d.x1, d.y + 1.25, d.z0 + 0.125, PAL.WHITE_WARM);
    vsDetail.fillBox(d.x0, d.y + 0.5, d.z1 - 0.125, d.x1, d.y + 1.25, d.z1, PAL.WHITE_WARM);
  }
  // Cute pitched conical/stepped fairy roofs on castle corner turrets
  for (const [rx, rz, ry, rpal] of [
    [cx - 9, cz - 7, 6.0, PAL.PINK_CORAL],
    [cx + 9, cz - 7, 6.0, PAL.SKY_BRIGHT],
    [cx - 4, cz + 7, 8.5, PAL.YELLOW_GOLD],
    [cx + 4, cz + 7, 8.5, PAL.MINT_BRIGHT],
  ]) {
    for (let step = 0; step < 5; step++) {
      const w = 2.0 - step * 0.35;
      vs.fillBox(rx - w, ry + step * 0.5, rz - w, rx + w, ry + (step + 1) * 0.5, rz + w, rpal);
    }
  }
  // Rope/Mesh bridge connecting east side turret to main deck -> open 4-pillar lookout gazebo
  vsDetail.fillBox(cx + 9, 4.0, cz - 1.5, cx + 16, 4.25, cz + 1.5, PAL.WOOD_WARM);
  for (const px of [cx + 15.25, cx + 19.5]) {
    for (const pz of [cz - 2.25, cz + 2.0]) {
      vs.fillBox(px, 0.25, pz, px + 0.35, 6.25, pz + 0.35, PAL.WHITE_WARM);
    }
  }
  vs.fillBox(cx + 15, 3.75, cz - 2.5, cx + 20, 4.25, cz + 2.5, PAL.YELLOW_LEMON);
  vsDetail.fillBox(cx + 15, 4.25, cz - 2.5, cx + 20, 5.0, cz - 2.375, PAL.WHITE_WARM);
  vsDetail.fillBox(cx + 15, 4.25, cz + 2.375, cx + 20, 5.0, cz + 2.5, PAL.WHITE_WARM);
  for (let st = 0; st < 4; st++) {
    const w = 2.5 - st * 0.5;
    vs.fillBox(cx + 17.5 - w, 6.25 + st * 0.5, cz - w, cx + 17.5 + w, 6.75 + st * 0.5, cz + w, PAL.CORAL_RED);
  }

  // 3 Kids Slides + Short Spiral Slide off the Water Castle
  const kidSlideCurves = [
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx - 8, 6.2, cz + 6),
        new THREE.Vector3(cx - 12, 4.2, cz + 12),
        new THREE.Vector3(cx - 16, 1.5, cz + 16),
      ]),
      pal: PAL.SLIDE_CORAL,
    },
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx + 8, 6.2, cz + 6),
        new THREE.Vector3(cx + 14, 3.8, cz + 11),
        new THREE.Vector3(cx + 19, 1.5, cz + 15),
      ]),
      pal: PAL.SLIDE_SKY,
    },
    {
      // Short kid spiral slide on left
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx - 10, 6.2, cz - 2),
        new THREE.Vector3(cx - 17, 4.8, cz - 5),
        new THREE.Vector3(cx - 21, 3.2, cz + 1),
        new THREE.Vector3(cx - 18, 1.6, cz + 7),
      ]),
      pal: PAL.SLIDE_YELLOW,
    },
  ];
  for (const ks of kidSlideCurves) {
    vs.fillSlideCurve(ks.curve, {
      type: 'flume',
      radius: 0.75,
      wallThickness: 0.25,
      steps: 64,
      palMain: ks.pal,
      palStripe: PAL.SLIDE_WHITE,
    });
    const endPt = ks.curve.getPointAt(1);
    waterSystem.addParticleEmitter({
      origin: [endPt.x, endPt.y, endPt.z],
      vel: [0, 2.5, 2.2],
      spread: [0.6, 0.4, 0.6],
      count: 14,
      life: 0.75,
      size: 0.14,
    });
  }

  // Animated Giant Tipping Bucket (pivot at (cx, 13.8, cz))
  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(cx, 13.8, cz);
  const bucketVS = new VoxelSpace(0.25);
  bucketVS.fillCylinder(0, -1.25, 0, 2.2, 3.25, (ix, iy, iz) => {
    const wy = iy * 0.25;
    if (wy > 1.0 && wy < 1.35) return PAL.YELLOW_GOLD;
    if (wy < -0.75) return PAL.SKY_DEEP;
    return PAL.SKY_BRIGHT;
  }, true, 1.7);
  bucketVS.fillCylinder(0, -1.25, 0, 1.7, 0.35, PAL.SKY_DEEP); // bucket bottom
  // Giant tipping bucket ring crest
  const bucketMesh = buildMeshesFromVoxelSpace(bucketVS, materialSet, { name: 'giant-tipping-bucket' });
  bucketPivot.add(bucketMesh);
  group.add(bucketPivot);

  // Overhead feed pipe filling the bucket
  vs.fillBox(cx - 0.5, 11.0, cz - 3.5, cx + 0.5, 17.5, cz - 2.5, PAL.METAL_BLUE);
  vs.fillBox(cx - 0.5, 16.75, cz - 3.5, cx + 0.5, 17.5, cz + 0.25, PAL.METAL_BLUE);
  waterSystem.addWaterfallColumn({
    origin: [cx, 16.5, cz],
    dir: [0, -1, 0],
    length: 2.5,
    width: 0.4,
    speed: 4.5,
    count: 10,
  });

  // Giant Tipping Bucket Cascading Waterfalls & Multi-Layer Splash Emitters!
  waterSystem.addWaterfallColumn({
    origin: [cx, 13.2, cz + 2.2],
    dir: [0, -1, 0.32],
    length: 12.2,
    width: 5.5,
    speed: 10.5,
    count: 95,
    mode: 'bucket',
  });
  waterSystem.addParticleEmitter({
    origin: [cx, 8.8, cz + 3.8],
    vel: [0, 3.8, 3.2],
    spread: [4.2, 2.2, 3.5],
    gravity: -12.0,
    count: 90,
    life: 1.25,
    size: 0.22,
    mode: 'bucket',
  });
  waterSystem.addParticleEmitter({
    origin: [cx, 1.2, cz + 5.8],
    vel: [0, 4.6, 2.8],
    spread: [6.0, 1.8, 4.2],
    gravity: -11.5,
    count: 110,
    life: 1.15,
    size: 0.24,
    mode: 'bucket',
  });

  // Rotating Waterwheels on Kids Castle
  const waterwheels = [];
  for (const [wx, wy, wz] of [[cx - 9.5, 4.5, cz + 3], [cx + 9.5, 4.5, cz + 3]]) {
    const wvs = new VoxelSpace(0.25);
    wvs.fillCylinder(0, -0.25, 0, 1.6, 0.5, PAL.YELLOW_LEMON, true, 1.2);
    wvs.fillBox(-1.75, -0.125, -0.25, 1.75, 0.125, 0.25, PAL.PINK_CORAL);
    wvs.fillBox(-0.25, -1.75, -0.25, 0.25, 1.75, 0.25, PAL.PINK_CORAL);
    const wm = buildMeshesFromVoxelSpace(wvs, materialSet, { name: 'castle-waterwheel' });
    wm.rotation.z = Math.PI * 0.5;
    wm.position.set(wx, wy, wz);
    group.add(wm);
    waterwheels.push(wm);
  }

  // 3 Mushroom & Flower Spray Umbrellas + Animal Water Sprayers + Splash Pad
  for (const [ux, uz, capPal] of [[-126, 74, PAL.PINK_CORAL], [-82, 74, PAL.YELLOW_GOLD], [-126, 98, PAL.MINT_BRIGHT]]) {
    vs.fillCylinder(ux, 0.75, uz, 0.35, 3.0, PAL.WHITE_WARM);
    vs.fillEllipsoid(ux, 3.9, uz, 2.0, 0.9, 2.0, (ix, iy, iz, ny) => ny > -0.1 ? capPal : -1);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      waterSystem.addParticleEmitter({
        origin: [ux + Math.cos(a) * 1.75, 3.6, uz + Math.sin(a) * 1.75],
        vel: [Math.cos(a) * 1.1, -1.5, Math.sin(a) * 1.1],
        spread: [0.18, 0.2, 0.18],
        gravity: -8.5,
        count: 5,
        life: 0.75,
        size: 0.13,
      });
    }
  }
  // Cute Animal Water Sprayers (Voxel Duck, Dolphin, Whale)
  const animalSpots = [
    { x: -120, z: 86, pal: PAL.YELLOW_GOLD },
    { x: -86, z: 96, pal: PAL.SKY_BRIGHT },
    { x: -94, z: 72, pal: PAL.PINK_SAKURA },
  ];
  for (const an of animalSpots) {
    vs.fillEllipsoid(an.x, 1.35, an.z, 1.1, 0.9, 1.4, an.pal);
    vs.fillEllipsoid(an.x, 2.25, an.z + 0.6, 0.65, 0.65, 0.7, an.pal);
    waterSystem.addParticleEmitter({
      origin: [an.x, 2.4, an.z + 1.2],
      vel: [0, 3.6, 3.2],
      spread: [0.2, 0.25, 0.2],
      count: 10,
      life: 0.95,
      size: 0.14,
    });
  }
  // Ground Splash Pad jets (along x in [-76, -68], z in [78, 96])
  for (let gz = 80; gz <= 94; gz += 4.5) {
    vs.fillCylinder(-71, 1.25, gz, 0.4, 0.35, PAL.SKY_CYAN);
    waterSystem.addParticleEmitter({
      origin: [-71, 1.65, gz],
      vel: [0, 5.2, 0],
      spread: [0.15, 0.3, 0.15],
      count: 8,
      life: 1.0,
      size: 0.13,
    });
  }
  // Kids Zone Signboard & Shaded Bench Canopy
  vs.fillBox(-70, 1.5, 106, -58, 4.5, 111, PAL.WHITE_WARM);
  vs.fillBox(-70.5, 4.5, 105.5, -57.5, 5.0, 111.5, PAL.PINK_SAKURA);
  group.add(createSignboardMesh(vs, -68, 3.2, 92, 4.2, 2.0, {
    code: 'K1',
    title: '儿童戏水城堡',
    subtitle: 'SPLASH CASTLE & BUCKET',
    accent: '#f472b6',
    icon: 'wave',
  }, Math.PI * 0.5));
  registerPalm(-142, 1.5, 106, 8.0, -0.5, 0.3, 11);
  registerPalm(-142, 1.5, 70, 7.5, -0.4, -0.3, 12);

  // =========================================================================
  // 3. DINING STREET, TERRACE & ICE CREAM TRUCK (Front-Right: x in [+62, +152], z in [+60, +114])
  // =========================================================================
  const shops = [
    { x: 82, z: 102, dir: -1, wPal: PAL.PINK_SAKURA, rPal: PAL.WHITE_WARM, prop: 'icecream' },
    { x: 104, z: 102, dir: -1, wPal: PAL.SKY_BRIGHT, rPal: PAL.YELLOW_LEMON, prop: 'shavedice' },
    { x: 126, z: 102, dir: -1, wPal: PAL.MINT_BRIGHT, rPal: PAL.WHITE_WARM, prop: 'juice' },
    { x: 82, z: 80, dir: 1, wPal: PAL.YELLOW_LEMON, rPal: PAL.SKY_BRIGHT, prop: 'burger' },
    { x: 104, z: 80, dir: 1, wPal: PAL.ORANGE_SUN, rPal: PAL.WHITE_WARM, prop: 'bbq' },
    { x: 126, z: 80, dir: 1, wPal: PAL.LAVENDER, rPal: PAL.PINK_SAKURA, prop: 'souvenir' },
  ];

  for (const sh of shops) {
    // Kiosk main body
    vs.fillBox(sh.x - 6, 1.5, sh.z - 4.5, sh.x + 6, 6.25, sh.z + 4.5, PAL.WHITE_WARM);
    // Serving window opening & counter
    const winZ = sh.dir < 0 ? sh.z - 4.5 : sh.z + 4.5;
    vs.fillBox(sh.x - 4, 2.75, winZ - 0.25, sh.x + 4, 4.75, winZ + 0.25, PAL.GLASS_WINDOW);
    // Striped front awning
    for (let ax = -5; ax <= 5; ax++) {
      const stripe = Math.abs(ax) % 2 === 0 ? sh.wPal : PAL.WHITE_WARM;
      const az = sh.dir < 0 ? sh.z - 6.25 : sh.z + 4.5;
      vs.fillBox(sh.x + ax, 5.0, az, sh.x + ax + 1, 5.5, az + 1.75, stripe);
    }
    // Roof trim
    vs.fillBox(sh.x - 6.5, 6.25, sh.z - 5.0, sh.x + 6.5, 6.75, sh.z + 5.0, sh.rPal);

    // Oversized Rooftop Voxel Props!
    const ry = 6.75;
    if (sh.prop === 'icecream') {
      vs.fillCylinder(sh.x, ry, sh.z, 1.2, 2.0, PAL.WOOD_LIGHT);
      vs.fillEllipsoid(sh.x, ry + 2.6, sh.z, 1.6, 1.4, 1.6, PAL.PINK_CORAL);
      vs.fillEllipsoid(sh.x + 0.6, ry + 3.8, sh.z, 1.1, 1.0, 1.1, PAL.YELLOW_LEMON);
    } else if (sh.prop === 'shavedice') {
      vs.fillCylinder(sh.x, ry, sh.z, 2.0, 1.0, PAL.SKY_BRIGHT);
      vs.fillEllipsoid(sh.x, ry + 1.8, sh.z, 1.8, 1.6, 1.8, PAL.WHITE_WARM);
      vs.fillEllipsoid(sh.x, ry + 2.6, sh.z, 1.2, 0.8, 1.2, PAL.SKY_CYAN);
    } else if (sh.prop === 'juice') {
      vs.fillCylinder(sh.x, ry, sh.z, 1.4, 3.2, PAL.ORANGE_SUN);
      vs.fillCylinder(sh.x, ry + 3.2, sh.z, 1.5, 0.35, PAL.WHITE_WARM);
      vs.fillBox(sh.x + 0.4, ry + 3.5, sh.z - 0.125, sh.x + 0.75, ry + 5.5, sh.z + 0.125, PAL.PINK_CORAL);
    } else if (sh.prop === 'burger') {
      vs.fillCylinder(sh.x, ry, sh.z, 2.0, 0.75, PAL.WOOD_WARM);
      vs.fillCylinder(sh.x, ry + 0.75, sh.z, 2.1, 0.5, PAL.WOOD_DARK);
      vs.fillCylinder(sh.x, ry + 1.25, sh.z, 2.2, 0.35, PAL.MINT_BRIGHT);
      vs.fillEllipsoid(sh.x, ry + 2.0, sh.z, 2.0, 1.0, 2.0, PAL.WOOD_LIGHT);
    } else if (sh.prop === 'bbq') {
      vs.fillBox(sh.x - 2.0, ry, sh.z - 1.25, sh.x + 2.0, ry + 1.5, sh.z + 1.25, PAL.CORAL_RED);
      vs.fillBox(sh.x - 0.25, ry + 1.5, sh.z - 0.25, sh.x + 0.25, ry + 3.5, sh.z + 0.25, PAL.YELLOW_GOLD);
    } else {
      vs.fillEllipsoid(sh.x, ry + 1.5, sh.z, 1.6, 1.6, 1.6, (ix, iy, iz) => (ix + iz) % 2 === 0 ? PAL.SKY_BRIGHT : PAL.YELLOW_LEMON);
    }
  }

  // Cute Ice Cream Truck parked on east street end (x = 142, z = 91)
  vs.fillBox(139, 2.0, 87, 145, 5.0, 95, PAL.PINK_SAKURA);
  vs.fillBox(139, 3.5, 87, 145, 5.0, 95, PAL.WHITE_WARM);
  vs.fillBox(139.25, 3.25, 86.75, 144.75, 4.5, 88.25, PAL.GLASS_WINDOW);
  for (const [wx, wz] of [[139.25, 88.5], [144.5, 88.5], [139.25, 93.5], [144.5, 93.5]]) {
    vs.fillBox(wx, 1.5, wz - 0.5, wx + 0.35, 2.25, wz + 0.5, PAL.SLIDE_NAVY);
  }
  vs.fillEllipsoid(142, 6.2, 91, 1.2, 1.4, 1.2, PAL.YELLOW_LEMON);

  // Dining Terrace facing Wave Pool (x in [66, 98], z in [63, 74])
  vs.fillBox(66, 1.5, 63, 98, 1.75, 74, PAL.WOOD_LIGHT);
  const terraceColors = [PAL.SKY_BRIGHT, PAL.YELLOW_LEMON, PAL.PINK_SAKURA, PAL.MINT_BRIGHT];
  for (let i = 0; i < 4; i++) {
    const ux = 71 + i * 7.5;
    const uz = 68.5;
    addVoxelUmbrellaSet(vs, ux, 1.75, uz, terraceColors[i], false);
    vs.fillCylinder(ux, 1.75, uz, 0.75, 0.75, PAL.WHITE_WARM);
  }
  group.add(createSignboardMesh(vs, 66, 3.2, 91, 4.4, 2.1, {
    code: 'D1',
    title: '夏日美食街',
    subtitle: 'FOOD COURT & TERRACE',
    accent: '#fb923c',
    icon: 'arch',
  }, -Math.PI * 0.5));
  registerPalm(148, 1.5, 108, 8.2, 0.4, 0.3, 21);
  registerPalm(148, 1.5, 68, 8.6, 0.5, -0.3, 22);

  // Build static voxel geometry for Front Zones
  group.add(buildMeshesFromVoxelSpace(vs, materialSet, { name: 'front-zones-voxels' }));
  group.add(buildMeshesFromVoxelSpace(vsDetail, materialSet, { name: 'front-zones-detail' }));

  const update = (t) => {
    const events = getMasterEvents(t);
    bucketPivot.rotation.x = events.bucketAngle;
    for (let i = 0; i < waterwheels.length; i++) {
      waterwheels[i].rotation.x = t * 1.6 * (i % 2 === 0 ? 1 : -1);
    }
  };

  return { group, update };
}
