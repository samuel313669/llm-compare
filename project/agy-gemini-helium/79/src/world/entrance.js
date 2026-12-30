// Entrance Plaza (Front Center: X -46..+46, Z +59..+118, Y = 3.0)
// Includes: Grand White & Sky-Blue Gate Arch with ring emblem & signage,
// ticket booths, turnstiles, ring & wave tiled plaza, choreographed central fountain,
// 2 two-story service buildings (Locker Rooms & Guest Center / Tube Rental),
// giant Park Map board, benches, flower beds, and palm accents.

import { MAT, PAL } from '../palette.js';
import { VOXEL, MINI } from '../voxel.js';
import { addPalmTree, addFlowerBed, addBuntingString } from './environment.js';
import { createGateSignCanvas, createLogoCanvas, createParkMapCanvas, createShopSignCanvas } from '../textures.js';

export function buildEntrancePlaza(mesh, signBatch, rng, waterMesh = null) {
  const Y = 3.0;

  // === 1. Plaza decorative tile floor (white + sky-blue rings & wave bands) ===
  mesh.box(-46, Y - 0.5, 59, 46, Y, 118, PAL.plazaLight, MAT.TILE, { aoTop: 1.0 });

  // Central concentric ring mosaic around fountain (0, 82)
  const fcx = 0, fcz = 82;
  const rings = [
    { r0: 15.5, r1: 17.5, col: PAL.skyLight },
    { r0: 11.5, r1: 13.0, col: PAL.lemonSoft },
    { r0: 7.0,  r1: 8.5,  col: PAL.plazaWave },
  ];
  for (const ring of rings) {
    for (let ix = -18; ix <= 18; ix += 0.5) {
      for (let iz = -18; iz <= 18; iz += 0.5) {
        const d = Math.hypot(ix, iz);
        if (d >= ring.r0 && d <= ring.r1) {
          mesh.box(fcx + ix, Y, fcz + iz, fcx + ix + 0.5, Y + 0.04, fcz + iz + 0.5, ring.col, MAT.TILE, { noSnap: true, step: VOXEL, mask: 4 });
        }
      }
    }
  }
  // Wave stripes across plaza north/south approach
  for (let x = -42; x <= 42; x += 1.0) {
    const wy = Math.sin(x * 0.22) * 1.4;
    mesh.box(x, Y, 66 + wy, x + 1.0, Y + 0.04, 67.25 + wy, PAL.plazaWave, MAT.TILE, { noSnap: true, mask: 4 });
    mesh.box(x, Y, 96 - wy, x + 1.0, Y + 0.04, 97.25 - wy, PAL.trimBlue, MAT.TILE, { noSnap: true, mask: 4 });
  }

  // Wide grand central walkway leading onto Main Bridge (X: -8..+8, Z: 58..118)
  mesh.box(-8, Y, 59, 8, Y + 0.05, 118, PAL.white, MAT.TILE, { noSnap: true, mask: 4 });

  // === 2. Grand Entrance Gate Arch (Z = 109, X = -22..+22) ===
  const gz = 109;
  // Flanking white sculptural piers
  for (const sx of [-1, 1]) {
    const px = sx * 13.5;
    mesh.box(px - 2.25, Y, gz - 2.5, px + 2.25, Y + 10.5, gz + 2.5, PAL.white, MAT.GLOSSY);
    mesh.box(px - 2.5, Y + 9.75, gz - 2.75, px + 2.5, Y + 10.5, gz + 2.75, PAL.skyBlue, MAT.GLOSSY);
    mesh.box(px - 1.5, Y + 2.0, gz - 2.75, px + 1.5, Y + 8.5, gz + 2.75, PAL.skyLight, MAT.GLOSSY);
    // Decorative wave fin on sides
    mesh.box(px + sx * 2.25, Y, gz - 1.25, px + sx * 3.75, Y + 7.5, gz + 1.25, PAL.white, MAT.GLOSSY);
    mesh.box(px + sx * 3.75, Y, gz - 1.0, px + sx * 4.75, Y + 5.0, gz + 1.0, PAL.lemon, MAT.GLOSSY);
  }
  // Sweeping sky-blue & white canopy roof spanning across the gate
  mesh.box(-17.5, Y + 10.5, gz - 3.75, 17.5, Y + 12.25, gz + 3.75, PAL.white, MAT.GLOSSY);
  mesh.box(-18.5, Y + 12.25, gz - 4.25, 18.5, Y + 13.75, gz + 4.25, PAL.skyBlue, MAT.GLOSSY);
  // Stepped arch wave crest on roof
  mesh.box(-13.5, Y + 13.75, gz - 3.25, 13.5, Y + 15.0, gz + 3.25, PAL.skyLight, MAT.GLOSSY);
  mesh.box(-7.5, Y + 15.0, gz - 2.25, 7.5, Y + 16.0, gz + 2.25, PAL.white, MAT.GLOSSY);
  // Giant iconic ring emblem above the gate
  mesh.disc(0, Y + 15.5, gz, 3.6, 1.25, PAL.skyBlue, MAT.GLOSSY);
  mesh.box(-2.0, Y + 15.2, gz - 1.5, 2.0, Y + 18.8, gz + 1.5, PAL.skyBlue, MAT.GLOSSY, { mask: 0 });
  // Vertical torus voxel ring facing ±Z
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    const rx = Math.cos(ang) * 3.2;
    const ry = Y + 18.8 + Math.sin(ang) * 3.2;
    mesh.cbox(rx, ry, gz, 1.25, 1.25, 1.25, a % 6 === 0 ? PAL.lemon : PAL.skyBlue, MAT.GLOSSY);
  }

  // Gate signboard textures (both front +Z and park-facing -Z!)
  const gateCanvas = createGateSignCanvas();
  signBatch.add(0, Y + 12.4, gz + 4.35, 21.0, 5.2, '+Z', gateCanvas, { emissive: 0.08 });
  signBatch.add(0, Y + 12.4, gz - 4.35, 21.0, 5.2, '-Z', gateCanvas, { emissive: 0.08 });
  const logoCanvas = createLogoCanvas();
  signBatch.add(0, Y + 18.8, gz + 1.0, 4.6, 4.6, '+Z', logoCanvas, { emissive: 0.05 });
  signBatch.add(0, Y + 18.8, gz - 1.0, 4.6, 4.6, '-Z', logoCanvas, { emissive: 0.05 });

  // Ticket booths flanking the arch
  for (const sx of [-1, 1]) {
    const bx = sx * 21.5;
    mesh.box(bx - 4.5, Y, gz - 2.75, bx + 4.5, Y + 4.25, gz + 2.75, PAL.white, MAT.GLOSSY);
    mesh.box(bx - 5.0, Y + 4.25, gz - 3.25, bx + 5.0, Y + 5.0, gz + 3.25, sx < 0 ? PAL.skyBlue : PAL.mint, MAT.GLOSSY);
    mesh.box(bx - 3.5, Y + 1.5, gz + 2.6, bx + 3.5, Y + 3.5, gz + 2.85, PAL.glassWindow, MAT.GLOSSY);
    mesh.box(bx - 3.75, Y + 1.25, gz + 2.75, bx + 3.75, Y + 1.5, gz + 3.25, PAL.lemon, MAT.GLOSSY);
    // Ticket sign
    const tSign = createShopSignCanvas(sx < 0 ? 'TK' : 'IN', sx < 0 ? '售票处' : '检票入园', sx < 0 ? 'TICKETS' : 'ENTRANCE', sx < 0 ? '#31B2F4' : '#41DFB1');
    signBatch.add(bx, Y + 5.8, gz + 3.0, 6.2, 1.9, '+Z', tSign);
  }
  // Turnstiles across center opening
  for (let tx = -9.5; tx <= 9.5; tx += 3.16) {
    if (Math.abs(tx) < 1.2) continue;
    mesh.box(tx - 0.375, Y, gz - 1.0, tx + 0.375, Y + 1.25, gz + 1.0, PAL.white, MAT.METAL);
    mesh.box(tx - 0.25, Y + 1.25, gz - 0.5, tx + 0.25, Y + 1.375, gz + 0.5, PAL.mint, MAT.EMISSIVE, { step: MINI, emissive: 0.4 });
  }
  // Decorative bunting strings connecting gate to side buildings
  addBuntingString(mesh, [-16, Y + 10.2, gz], [-28, Y + 8.5, 96], 1.6, 10);
  addBuntingString(mesh, [16, Y + 10.2, gz], [28, Y + 8.5, 96], 1.6, 10);

  // === 3. Central Ground Fountain (0, 82) ===
  // Recessed shallow sparkling ring basin with white coping rim
  mesh.disc(fcx, Y, fcz, 6.25, 0.5, PAL.white, MAT.TILE);
  mesh.disc(fcx, Y + 0.125, fcz, 5.25, 0.25, PAL.poolFloor, MAT.TILE, { wet: 1.0 });
  if (waterMesh) waterMesh.flatDisc(fcx, fcz, 5.15, Y + 0.44, 0.35, 3, 24);
  // Brass/white nozzle pedestals
  mesh.disc(fcx, Y + 0.25, fcz, 1.25, 0.75, PAL.white, MAT.TILE);
  mesh.cbox(fcx, Y + 1.0, fcz, 1.0, 0.5, 1.0, PAL.skyBlue, MAT.METAL);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    mesh.cbox(fcx + Math.cos(a) * 3.5, Y + 0.5, fcz + Math.sin(a) * 3.5, 0.5, 0.25, 0.5, PAL.metal, MAT.METAL);
  }

  // === 4. Two 2-Story Service Buildings flanking Plaza ===
  const buildServiceBuilding = (cx, cz, signX, code, title, sub, accentCol) => {
    const w = 13.5, d = 24.0;
    const x0 = cx - w * 0.5, x1 = cx + w * 0.5;
    const z0 = cz - d * 0.5, z1 = cz + d * 0.5;
    // Ground floor + 2nd floor white lacquered shell
    mesh.box(x0, Y, z0, x1, Y + 9.25, z1, PAL.white, MAT.GLOSSY);
    // Floor divider band & crisp sky-blue overhang roof
    mesh.box(x0 - 0.5, Y + 4.5, z0 - 0.5, x1 + 0.5, Y + 5.0, z1 + 0.5, PAL.skyLight, MAT.GLOSSY);
    mesh.box(x0 - 1.25, Y + 9.25, z0 - 1.25, x1 + 1.25, Y + 10.25, z1 + 1.25, PAL.skyBlue, MAT.GLOSSY);
    mesh.box(x0 - 0.25, Y + 10.25, z0 - 0.25, x1 + 0.25, Y + 11.25, z1 + 0.25, PAL.white, MAT.GLOSSY);
    // Big glass windows facing plaza
    const faceX = signX < 0 ? x1 + 0.05 : x0 - 0.3;
    for (let wz = z0 + 2.5; wz <= z1 - 4.5; wz += 5.5) {
      mesh.box(faceX, Y + 1.0, wz, faceX + 0.25, Y + 3.75, wz + 3.75, PAL.glassWindow, MAT.GLOSSY);
      mesh.box(faceX, Y + 5.75, wz, faceX + 0.25, Y + 8.5, wz + 3.75, PAL.glassWindow, MAT.GLOSSY);
      // Horizontal sun louvers (遮阳百叶)
      for (let ly = Y + 6.0; ly < Y + 8.5; ly += 0.75) {
        mesh.box(faceX + (signX < 0 ? 0.25 : -0.375), ly, wz - 0.25, faceX + (signX < 0 ? 0.625 : 0.0), ly + 0.125, wz + 4.0, PAL.white, MAT.METAL, { step: MINI });
      }
      // Small awning over ground floor window
      mesh.box(faceX + (signX < 0 ? 0 : -1.0), Y + 3.75, wz - 0.25, faceX + (signX < 0 ? 1.25 : 0.25), Y + 4.25, wz + 4.0, accentCol, MAT.FABRIC);
    }
    // Roof sign placard
    const canvas = createShopSignCanvas(code, title, sub, signX < 0 ? '#31B2F4' : '#41DFB1');
    signBatch.add(cx, Y + 12.6, z1 - 0.1, 12.0, 3.6, '+Z', canvas);
    signBatch.add(cx + (signX < 0 ? 6.6 : -6.6), Y + 12.6, cz, 12.0, 3.6, signX < 0 ? '+X' : '-X', canvas);
    // Decorative rooftop A/C louvers & ring icon
    mesh.box(cx - 2.5, Y + 11.25, cz - 2.5, cx + 2.5, Y + 12.75, cz + 2.5, PAL.whiteSoft, MAT.METAL);
    mesh.cbox(cx, Y + 13.0, cz - 8.5, 4.0, 0.75, 4.0, accentCol, MAT.GLOSSY);
  };
  buildServiceBuilding(-34, 83, -1, 'LC', '更衣室·储物柜', 'LOCKERS & SHOWERS', PAL.lemon);
  buildServiceBuilding(34, 83, 1, 'GS', '游客中心·泳圈租借', 'GUESTS & RENTALS', PAL.pink);

  // === 5. Giant Park Map Board near entrance ===
  const mx = -14.5, mz = 68;
  mesh.box(mx - 0.5, Y, mz - 0.5, mx + 0.5, Y + 5.5, mz + 0.5, PAL.white, MAT.METAL);
  mesh.box(mx - 5.5, Y + 1.5, mz - 0.4, mx + 5.5, Y + 7.25, mz + 0.4, PAL.skyBlue, MAT.GLOSSY);
  const mapCanvas = createParkMapCanvas();
  signBatch.add(mx, Y + 4.35, mz + 0.45, 9.8, 5.1, '+Z', mapCanvas);
  signBatch.add(mx, Y + 4.35, mz - 0.45, 9.8, 5.1, '-Z', mapCanvas);

  // Complementary Welcome Sign on East side of entrance
  const rx = 14.5, rz = 68;
  mesh.box(rx - 0.375, Y, rz - 0.375, rx + 0.375, Y + 4.75, rz + 0.375, PAL.white, MAT.METAL);
  const dirCanvas = createShopSignCanvas('GO', '前方造浪池', '← 戏水城堡 | 美食街 →', '#31B2F4');
  signBatch.add(rx, Y + 4.0, rz + 0.42, 6.8, 2.2, '+Z', dirCanvas);

  // === 6. Benches, Flower Beds & Palms around Plaza ===
  const benchPos = [
    [-11, 76], [11, 76], [-11, 88], [11, 88],
    [-19, 82], [19, 82],
  ];
  for (const [bx, bz] of benchPos) {
    mesh.box(bx - 1.5, Y, bz - 0.5, bx + 1.5, Y + 0.625, bz + 0.5, PAL.woodLight, MAT.WOOD, { step: MINI });
    mesh.box(bx - 1.5, Y + 0.625, bz + 0.375, bx + 1.5, Y + 1.25, bz + 0.5, PAL.white, MAT.GLOSSY, { step: MINI });
    mesh.box(bx - 1.25, Y, bz - 0.375, bx - 1.0, Y + 0.5, bz + 0.375, PAL.skyBlue, MAT.METAL, { step: MINI });
    mesh.box(bx + 1.0, Y, bz - 0.375, bx + 1.25, Y + 0.5, bz + 0.375, PAL.skyBlue, MAT.METAL, { step: MINI });
  }
  addFlowerBed(mesh, -24, Y, 62, -16, 65.5, rng);
  addFlowerBed(mesh, 16, Y, 62, 24, 65.5, rng);
  addFlowerBed(mesh, -24, Y, 96, -15, 100, rng);
  addFlowerBed(mesh, 15, Y, 96, 24, 100, rng);

  // Tall sculptural palm trees framing the plaza axis
  addPalmTree(mesh, -22, Y, 73, rng, 1.15, 0.2);
  addPalmTree(mesh, 22, Y, 73, rng, 1.15, Math.PI - 0.2);
  addPalmTree(mesh, -22, Y, 92, rng, 1.05, -0.3);
  addPalmTree(mesh, 22, Y, 92, rng, 1.05, Math.PI + 0.3);

  // Wide steps leading from Plaza (Y=3.0, Z=59) onto Main Bridge (Y=3.0) and side ramps
  for (let i = 0; i < 4; i++) {
    const stepY = Y - i * 0.25;
    const z0 = 59.0 - i * 0.5;
    mesh.box(-46, stepY - 0.25, z0 - 0.5, -9, stepY, z0, PAL.whiteSoft, MAT.TILE);
    mesh.box(9, stepY - 0.25, z0 - 0.5, 46, stepY, z0, PAL.whiteSoft, MAT.TILE);
  }
}
