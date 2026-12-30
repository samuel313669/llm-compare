// Front-Left Kids Splash Zone (5-tier Splash Castle + Giant Tipping Bucket + Water Wheel +
// mushroom/flower umbrellas + ground jets + animal spouts + mini spiral slide + parent pergolas)
// Front-Right Dining Street (6 cute distinct shops w/ giant rooftop props, sea-view terrace, ice cream truck).

import { MAT, PAL, UMBRELLA_CYCLE } from '../palette.js';
import { VOXEL, MINI } from '../voxel.js';
import { addPalmTree, addFlowerBed, addBuntingString } from './environment.js';
import { createShopSignCanvas } from '../textures.js';

export function buildKidsAndDining(mesh, waterMesh, signBatch, rng) {
  const Y = 3.0; // Front row elevated ground

  // =========================================================================
  // 1. KIDS SPLASH ZONE (Front-Left: X -126..-52, Z +62..+112)
  // =========================================================================
  // Warm safety-tile floor surround (cut cleanly around shallow pool X:-112..-68, Z:68..98!)
  mesh.box(-126, Y - 0.5, 62, -52, Y, 68, PAL.lemonSoft, MAT.TILE, { mask: 4 });
  mesh.box(-126, Y - 0.5, 98, -52, Y, 112, PAL.lemonSoft, MAT.TILE, { mask: 4 });
  mesh.box(-126, Y - 0.5, 68, -112, Y, 98, PAL.lemonSoft, MAT.TILE, { mask: 4 });
  mesh.box(-68, Y - 0.5, 68, -52, Y, 98, PAL.lemonSoft, MAT.TILE, { mask: 4 });
  // Shallow splash pool (X: -112..-68, Z: +68..+98, floor Y=2.45, water Y=2.86)
  const spX0 = -112, spX1 = -68, spZ0 = 68, spZ1 = 98;
  mesh.box(spX0, 2.0, spZ0, spX1, 2.45, spZ1, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(spX0 - 0.5, 2.45, spZ0 - 0.5, spX1 + 0.5, Y + 0.125, spZ0, PAL.white, MAT.TILE, { wet: 0.7 });
  mesh.box(spX0 - 0.5, 2.45, spZ1, spX1 + 0.5, Y + 0.125, spZ1 + 0.5, PAL.white, MAT.TILE, { wet: 0.7 });
  mesh.box(spX0 - 0.5, 2.45, spZ0, spX0, Y + 0.125, spZ1, PAL.white, MAT.TILE, { wet: 0.7 });
  mesh.box(spX1, 2.45, spZ0, spX1 + 0.5, Y + 0.125, spZ1, PAL.white, MAT.TILE, { wet: 0.7 });
  waterMesh.flatRect(spX0, spZ0, spX1, spZ1, 2.86, 0.42, 3, 0, 0, 8, 6);

  // --- 5-Tier Colorful Splash Castle (Centered at X=-90, Z=83) ---
  const cx = -90, cz = 83;
  // Supporting tower posts rising through 4-5 playful platforms
  const colPosts = [
    [-97, 77, PAL.skyBlue], [-83, 77, PAL.pink],
    [-97, 89, PAL.lemon],   [-83, 89, PAL.mint],
    [-90, 77, PAL.lavender],[-90, 89, PAL.coral],
  ];
  for (const [px, pz, col] of colPosts) {
    mesh.box(px - 0.5, 2.45, pz - 0.5, px + 0.5, Y + 12.25, pz + 0.5, col, MAT.GLOSSY);
  }
  // Tier platforms (4 main decks stepping up!)
  const tiers = [
    { x0: -98, z0: 76, x1: -82, z1: 90, y: Y + 2.5, col: PAL.lemon },
    { x0: -97, z0: 78, x1: -85, z1: 88, y: Y + 5.25, col: PAL.skyLight },
    { x0: -93, z0: 77, x1: -82, z1: 87, y: Y + 7.75, col: PAL.pinkSoft },
    { x0: -94, z0: 79, x1: -86, z1: 87, y: Y + 10.5, col: PAL.mint },
  ];
  for (const t of tiers) {
    mesh.box(t.x0, t.y, t.z0, t.x1, t.y + 0.5, t.z1, t.col, MAT.GLOSSY, { wet: 0.55 });
    // Safety railings (fine 0.125m)
    mesh.box(t.x0, t.y + 0.5, t.z0, t.x1, t.y + 1.5, t.z0 + 0.25, PAL.white, MAT.METAL, { step: MINI });
    mesh.box(t.x0, t.y + 0.5, t.z1 - 0.25, t.x1, t.y + 1.5, t.z1, PAL.white, MAT.METAL, { step: MINI });
  }
  // Playful little conical voxel roofs atop castle corners
  const roofs = [
    { x: -97, z: 77, y: Y + 12.25, c: PAL.pink },
    { x: -83, z: 77, y: Y + 12.25, c: PAL.skyBlue },
    { x: -97, z: 89, y: Y + 12.25, c: PAL.mint },
    { x: -83, z: 89, y: Y + 12.25, c: PAL.lemon },
  ];
  for (const r of roofs) {
    mesh.cbox(r.x, r.y + 0.5, r.z, 3.25, 0.75, 3.25, r.c, MAT.GLOSSY);
    mesh.cbox(r.x, r.y + 1.25, r.z, 2.25, 0.75, 2.25, PAL.white, MAT.GLOSSY);
    mesh.cbox(r.x, r.y + 2.0, r.z, 1.25, 0.75, 1.25, r.c, MAT.GLOSSY);
    mesh.cbox(r.x, r.y + 2.6, r.z, 0.5, 0.75, 0.5, PAL.lemon, MAT.MATTE);
  }
  // Rope net bridge connecting east edge platform to mini tower
  mesh.box(-82, Y + 3.0, 82, -74, Y + 3.375, 84, PAL.woodLight, MAT.WOOD, { step: MINI });
  mesh.box(-75, 2.45, 81, -72, Y + 6.5, 85, PAL.skyBlue, MAT.GLOSSY);
  mesh.box(-75.5, Y + 6.5, 80.5, -71.5, Y + 7.5, 85.5, PAL.lemon, MAT.GLOSSY);

  // Giant Tipping Bucket cradle frame atop center (bucket itself animated in dynamic mesh!)
  const bucketPivot = [cx, Y + 14.5, cz + 0.25];
  mesh.box(cx - 3.0, Y + 11.0, cz - 0.5, cx - 2.25, Y + 15.25, cz + 0.5, PAL.skyBlue, MAT.METAL);
  mesh.box(cx + 2.25, Y + 11.0, cz - 0.5, cx + 3.0, Y + 15.25, cz + 0.5, PAL.skyBlue, MAT.METAL);
  // Water supply pipe rising into bucket
  mesh.box(cx - 0.375, Y + 11.0, cz - 1.5, cx + 0.375, Y + 17.5, cz - 0.75, PAL.white, MAT.METAL);
  mesh.box(cx - 0.375, Y + 17.0, cz - 1.5, cx + 0.375, Y + 17.75, cz + 0.25, PAL.skyLight, MAT.METAL);

  // Mini slides shooting off the Splash Castle!
  const addMiniSlide = (sx, sy, sz, dx, dz, col) => {
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = sx + dx * t;
      const pz = sz + dz * t;
      const py = sy * (1 - t) + 2.9 * t + Math.sin(t * Math.PI) * 0.45;
      mesh.cbox(px, py, pz, 1.9, 0.45, 1.45, col, MAT.GLOSSY, { wet: 0.75, step: MINI, noSnap: true });
      mesh.cbox(px + (Math.abs(dz) > Math.abs(dx) ? 0.85 : 0), py + 0.3, pz + (Math.abs(dx) > Math.abs(dz) ? 0.85 : 0), 0.35, 0.5, 0.45, PAL.white, MAT.GLOSSY, { step: MINI, noSnap: true });
      mesh.cbox(px - (Math.abs(dz) > Math.abs(dx) ? 0.85 : 0), py + 0.3, pz - (Math.abs(dx) > Math.abs(dz) ? 0.85 : 0), 0.35, 0.5, 0.45, PAL.white, MAT.GLOSSY, { step: MINI, noSnap: true });
    }
  };
  addMiniSlide(-98, Y + 5.25, 81, -9, -1, PAL.pink);
  addMiniSlide(-82, Y + 5.25, 87, 9, 4, PAL.skyBlue);
  addMiniSlide(-90, Y + 3.0, 90, 0, 6.5, PAL.lemon);

  // Mini spiral slide on east side of splash pool
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const a = t * Math.PI * 2.2;
    const px = -73.5 + Math.cos(a) * 2.5;
    const pz = 83 + Math.sin(a) * 2.5;
    const py = Y + 6.0 * (1 - t) + 2.85 * t;
    mesh.cbox(px, py, pz, 1.35, 0.35, 1.35, i % 3 === 0 ? PAL.white : PAL.mint, MAT.GLOSSY, { wet: 0.8, step: MINI, noSnap: true });
  }

  // Water Wheel mount descriptor (wheel spins dynamically on south face!)
  const wheelPos = [-95, Y + 5.0, 90.4];
  // Water guns on castle deck edges
  for (const [gx, gz] of [[-96, 89.2], [-84, 89.2], [-96, 76.8]]) {
    mesh.cbox(gx, Y + 3.6, gz, 0.4, 1.2, 0.4, PAL.white, MAT.METAL, { step: MINI });
    mesh.cbox(gx, Y + 4.1, gz + (gz > 80 ? 0.5 : -0.5), 0.35, 0.35, 1.1, PAL.coral, MAT.GLOSSY, { step: MINI });
  }

  // --- Mushroom & Flower Spray Umbrellas (蘑菇/花朵喷淋伞) ---
  const umbrellas = [
    { x: -106, z: 74, type: 'mushroom', c: PAL.coral },
    { x: -75,  z: 73, type: 'flower',   c: PAL.pink },
    { x: -105, z: 93, type: 'flower',   c: PAL.lemon },
  ];
  for (const u of umbrellas) {
    mesh.box(u.x - 0.375, 2.45, u.z - 0.375, u.x + 0.375, Y + 3.5, u.z + 0.375, PAL.white, MAT.GLOSSY);
    mesh.disc(u.x, Y + 3.25, u.z, 2.75, 0.625, u.c, MAT.GLOSSY, { step: MINI });
    mesh.disc(u.x, Y + 3.875, u.z, 1.75, 0.5, u.type === 'mushroom' ? PAL.white : PAL.lemon, MAT.GLOSSY, { step: MINI });
  }

  // --- Cute Voxel Animal Spout Sculptures (Dolphin, Frog, Duck) ---
  // Yellow Duck at (-82, 72)
  mesh.cbox(-82, 3.3, 72, 1.5, 1.2, 2.0, PAL.lemon, MAT.GLOSSY);
  mesh.cbox(-82, 4.1, 72.7, 1.1, 1.0, 1.1, PAL.lemon, MAT.GLOSSY);
  mesh.cbox(-82, 4.0, 73.4, 0.7, 0.3, 0.6, PAL.apricot, MAT.GLOSSY, { step: MINI });
  // Mint Frog at (-98, 72)
  mesh.cbox(-98, 3.2, 72, 1.6, 1.0, 1.6, PAL.mint, MAT.GLOSSY);
  mesh.cbox(-98.5, 3.9, 72.4, 0.5, 0.5, 0.5, PAL.white, MAT.GLOSSY, { step: MINI });
  mesh.cbox(-97.5, 3.9, 72.4, 0.5, 0.5, 0.5, PAL.white, MAT.GLOSSY, { step: MINI });
  // Sky Dolphin arch at (-90, 69.5)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    mesh.cbox(-91.5 + t * 3, 2.9 + Math.sin(t * Math.PI) * 2.2, 69.5, 0.7, 0.7, 0.7, PAL.skyBlue, MAT.GLOSSY, { step: MINI, noSnap: true });
  }

  // Shaded Parent Pergolas & Benches bordering Kids Zone
  for (const px of [-118, -62]) {
    mesh.box(px - 3.5, Y, 76, px + 3.5, Y + 3.75, 92, PAL.woodLight, MAT.WOOD, { mask: 0 });
    for (const sx of [-3, 3]) {
      for (const sz of [77, 84, 91]) {
        mesh.box(px + sx - 0.25, Y, sz - 0.25, px + sx + 0.25, Y + 3.75, sz + 0.25, PAL.white, MAT.GLOSSY);
      }
    }
    mesh.box(px - 3.75, Y + 3.75, 76.25, px + 3.75, Y + 4.125, 91.75, PAL.trimBlue, MAT.FABRIC, { step: MINI });
    // Benches inside
    for (const bz of [79, 86]) {
      mesh.box(px - 2.0, Y, bz - 0.5, px + 2.0, Y + 0.625, bz + 0.5, PAL.woodMid, MAT.WOOD, { step: MINI });
    }
  }
  const kidsSign = createShopSignCanvas('K1', '儿童戏水城堡', 'SPLASH CASTLE', '#FFE14D', '#FFFFFF');
  signBatch.add(-90, Y + 4.4, 102.5, 9.6, 2.9, '+Z', kidsSign);
  mesh.box(-90.25, Y, 102.25, -89.75, Y + 3.1, 102.75, PAL.white, MAT.METAL);

  addPalmTree(mesh, -120, Y, 66, rng, 0.9, 0.4);
  addPalmTree(mesh, -58, Y, 104, rng, 0.95, 2.2);
  addFlowerBed(mesh, -118, Y, 101, -98, 106, rng);

  // =========================================================================
  // 2. DINING STREET (Front-Right: X +52..+140, Z +62..+112)
  // =========================================================================
  mesh.box(52, Y - 0.5, 62, 140, Y, 112, PAL.whiteWarm, MAT.TILE, { mask: 4 });
  // Decorative pedestrian lane running east-west at Z=86..96
  mesh.box(52, Y, 86, 140, Y + 0.04, 96, PAL.plazaTile, MAT.TILE, { noSnap: true, mask: 4 });

  // 6 Cute Shops (3 on South row facing -Z, 3 on North row facing +Z)
  const shops = [
    { x: 68,  z: 102, dir: '-Z', code: '01', name: '冰淇淋屋', sub: 'ICE CREAM',  wall: PAL.white, roof: PAL.pink,     prop: 'icecream' },
    { x: 92,  z: 102, dir: '-Z', code: '02', name: '夏日刨冰', sub: 'SHAVED ICE', wall: PAL.white, roof: PAL.skyBlue,  prop: 'shavedice' },
    { x: 116, z: 102, dir: '-Z', code: '03', name: '鲜果冷饮', sub: 'FRESH JUICE',wall: PAL.white, roof: PAL.lemon,    prop: 'drink' },
    { x: 74,  z: 78,  dir: '+Z', code: '04', name: '阳光汉堡', sub: 'SUN BURGER', wall: PAL.white, roof: PAL.coral,    prop: 'burger' },
    { x: 98,  z: 78,  dir: '+Z', code: '05', name: '海风烧烤', sub: 'BEACH BBQ',  wall: PAL.white, roof: PAL.mint,     prop: 'bbq' },
    { x: 122, z: 78,  dir: '+Z', code: '06', name: '晴空纪念品', sub: 'SOUVENIRS',wall: PAL.white, roof: PAL.lavender, prop: 'gift' },
  ];

  for (const s of shops) {
    const hw = 8.5, hd = 5.5;
    const faceZ = s.dir === '+Z' ? s.z + hd : s.z - hd;
    const signOff = s.dir === '+Z' ? 0.35 : -0.35;
    // Shop shell
    mesh.box(s.x - hw, Y, s.z - hd, s.x + hw, Y + 5.75, s.z + hd, s.wall, MAT.GLOSSY);
    // Colorful scalloped roof fascia
    mesh.box(s.x - hw - 0.5, Y + 5.75, s.z - hd - 0.5, s.x + hw + 0.5, Y + 6.75, s.z + hd + 0.5, s.roof, MAT.GLOSSY);
    mesh.box(s.x - hw + 0.5, Y + 6.75, s.z - hd + 0.5, s.x + hw - 0.5, Y + 7.25, s.z + hd - 0.5, PAL.white, MAT.GLOSSY);
    // Striped fabric awning over counter
    const awZ0 = s.dir === '+Z' ? faceZ : faceZ - 2.25;
    const awZ1 = s.dir === '+Z' ? faceZ + 2.25 : faceZ;
    for (let ax = -hw + 0.5; ax < hw - 0.5; ax += 2.0) {
      const alt = (Math.floor((ax + 10) / 2) % 2) === 0;
      mesh.box(s.x + ax, Y + 3.5, awZ0, s.x + ax + 2.0, Y + 4.125, awZ1, alt ? s.roof : PAL.white, MAT.FABRIC, { step: MINI });
    }
    // Service window & counter
    mesh.box(s.x - 5.5, Y + 1.25, faceZ - 0.15, s.x + 5.5, Y + 3.25, faceZ + 0.15, PAL.glassWindow, MAT.GLOSSY, { noSnap: true });
    mesh.box(s.x - 6.0, Y + 1.0, faceZ + (s.dir === '+Z' ? 0 : -0.75), s.x + 6.0, Y + 1.35, faceZ + (s.dir === '+Z' ? 0.75 : 0), PAL.woodLight, MAT.WOOD, { step: MINI });

    // Signage
    const hexMap = { icecream: '#FF8EB3', shavedice: '#31B2F4', drink: '#FFE14D', burger: '#FF7A66', bbq: '#41DFB1', gift: '#B49DF7' };
    const cv = createShopSignCanvas(s.code, s.name, s.sub, hexMap[s.prop]);
    signBatch.add(s.x, Y + 7.8, faceZ + signOff * 1.4, 9.0, 2.75, s.dir, cv);

    // === Giant Exaggerated Rooftop 3D Voxel Props! ===
    const ry = Y + 7.25;
    if (s.prop === 'icecream') {
      // Massive soft-serve ice cream cone!
      mesh.disc(s.x, ry, s.z, 1.5, 1.5, PAL.cone, MAT.MATTE, { step: VOXEL });
      mesh.disc(s.x, ry + 1.5, s.z, 2.25, 1.5, PAL.cone, MAT.MATTE);
      mesh.disc(s.x, ry + 3.0, s.z, 2.75, 1.5, PAL.iceCream1, MAT.GLOSSY);
      mesh.disc(s.x, ry + 4.5, s.z, 2.1, 1.25, PAL.iceCream2, MAT.GLOSSY);
      mesh.disc(s.x, ry + 5.75, s.z, 1.25, 1.0, PAL.iceCream3, MAT.GLOSSY);
      mesh.cbox(s.x, ry + 7.0, s.z, 0.75, 0.75, 0.75, PAL.redLife, MAT.GLOSSY);
    } else if (s.prop === 'drink') {
      // Huge cup with striped straw!
      mesh.disc(s.x, ry, s.z, 2.25, 4.75, PAL.lemon, MAT.GLOSSY);
      mesh.disc(s.x, ry + 4.75, s.z, 2.6, 0.75, PAL.white, MAT.GLOSSY);
      mesh.box(s.x + 0.5, ry + 5.0, s.z - 0.25, s.x + 1.0, ry + 8.5, s.z + 0.25, PAL.pink, MAT.GLOSSY);
      mesh.box(s.x + 1.0, ry + 8.0, s.z - 0.25, s.x + 2.5, ry + 8.5, s.z + 0.25, PAL.pink, MAT.GLOSSY);
    } else if (s.prop === 'shavedice') {
      mesh.disc(s.x, ry, s.z, 2.5, 1.5, PAL.white, MAT.GLOSSY);
      mesh.disc(s.x, ry + 1.5, s.z, 2.1, 1.5, PAL.skyLight, MAT.GLOSSY);
      mesh.disc(s.x, ry + 3.0, s.z, 1.25, 1.0, PAL.white, MAT.GLOSSY);
    } else if (s.prop === 'burger') {
      mesh.disc(s.x, ry, s.z, 2.6, 0.75, PAL.apricot, MAT.MATTE);
      mesh.disc(s.x, ry + 0.75, s.z, 2.75, 0.625, PAL.trunkDark, MAT.MATTE);
      mesh.disc(s.x, ry + 1.375, s.z, 2.8, 0.35, PAL.lemon, MAT.MATTE, { step: MINI });
      mesh.disc(s.x, ry + 1.75, s.z, 2.7, 0.35, PAL.grassLight, MAT.MATTE, { step: MINI });
      mesh.disc(s.x, ry + 2.1, s.z, 2.6, 1.0, PAL.apricot, MAT.MATTE);
    } else if (s.prop === 'gift') {
      // Giant floating pastel ring icon
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        mesh.cbox(s.x + Math.cos(ang) * 2.2, ry + 2.8 + Math.sin(ang) * 2.2, s.z, 1.0, 1.0, 1.0, a % 2 === 0 ? PAL.lavender : PAL.white, MAT.GLOSSY);
      }
    }
  }

  // Bunting strung across Dining Street!
  addBuntingString(mesh, [68, Y + 6.5, 96], [92, Y + 6.5, 84], 1.1, 10);
  addBuntingString(mesh, [92, Y + 6.5, 84], [116, Y + 6.5, 96], 1.1, 10);

  // --- Sea/Wave-Pool-Facing Umbrella Terrace (X: 54..134, Z: 62..71) ---
  for (let tx = 60; tx <= 128; tx += 12) {
    const c = UMBRELLA_CYCLE[Math.floor((tx - 60) / 12) % UMBRELLA_CYCLE.length];
    mesh.box(tx - 0.125, Y, 66.5 - 0.125, tx + 0.125, Y + 2.75, 66.5 + 0.125, PAL.white, MAT.METAL, { step: MINI });
    mesh.cbox(tx, Y + 2.8, 66.5, 4.2, 0.35, 4.2, c, MAT.FABRIC);
    mesh.cbox(tx, Y + 3.1, 66.5, 2.6, 0.25, 2.6, PAL.white, MAT.FABRIC);
    // Table & 4 little chairs
    mesh.cbox(tx, Y + 0.8, 66.5, 1.6, 0.2, 1.6, PAL.white, MAT.GLOSSY, { step: MINI });
    mesh.cbox(tx, Y + 0.35, 66.5, 0.3, 0.7, 0.3, PAL.skyBlue, MAT.METAL, { step: MINI });
    for (const [ox, oz] of [[-1.1, 0], [1.1, 0], [0, -1.1], [0, 1.1]]) {
      mesh.cbox(tx + ox, Y + 0.45, 66.5 + oz, 0.55, 0.45, 0.55, c, MAT.GLOSSY, { step: MINI });
    }
  }

  // --- Cute Parked Ice Cream Truck (X: 58, Z: 91) ---
  const vx = 58, vz = 91;
  mesh.box(vx - 3.25, Y + 0.5, vz - 1.5, vx + 3.25, Y + 3.25, vz + 1.5, PAL.white, MAT.GLOSSY);
  mesh.box(vx - 3.25, Y + 1.5, vz - 1.55, vx + 3.25, Y + 2.0, vz + 1.55, PAL.pink, MAT.GLOSSY, { noSnap: true });
  mesh.box(vx - 3.35, Y + 3.25, vz - 1.6, vx + 3.35, Y + 3.625, vz + 1.6, PAL.skyLight, MAT.GLOSSY, { step: MINI });
  // Windshield & giant roof scoop
  mesh.box(vx + 2.0, Y + 1.75, vz - 1.25, vx + 3.35, Y + 2.85, vz + 1.25, PAL.glassWindow, MAT.GLOSSY);
  mesh.cbox(vx - 0.5, Y + 4.35, vz, 1.6, 1.4, 1.6, PAL.iceCream1, MAT.GLOSSY);
  mesh.cbox(vx - 0.5, Y + 5.1, vz, 1.0, 0.75, 1.0, PAL.lemon, MAT.GLOSSY);
  // Wheels
  for (const wx of [vx - 2.0, vx + 2.0]) {
    for (const wz of [vz - 1.5, vz + 1.5]) {
      mesh.cbox(wx, Y + 0.45, wz, 0.9, 0.9, 0.45, PAL.tire, MAT.MATTE, { step: MINI });
    }
  }

  addPalmTree(mesh, 134, Y, 68, rng, 1.0, 0.8);
  addPalmTree(mesh, 134, Y, 102, rng, 1.0, 2.2);
  addFlowerBed(mesh, 52, Y, 104, 60, 109, rng);

  return {
    bucketPivot,
    wheelPos,
    mushroomUmbrellas: umbrellas.map((u) => ({ x: u.x, y: Y + 3.25, z: u.z })),
    groundJets: [
      [-103, Y + 0.1, 102], [-97, Y + 0.1, 102], [-83, Y + 0.1, 102], [-77, Y + 0.1, 102],
      [-65, Y + 0.1, 74], [-65, Y + 0.1, 82], [-65, Y + 0.1, 90],
    ],
    animalSpouts: [
      { pos: [-82, 4.0, 73.7], vel: [0, 3.8, 3.5] },
      { pos: [-98, 3.5, 73.0], vel: [0, 3.2, 3.2] },
    ],
  };
}
