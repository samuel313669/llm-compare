// Mid-row water core: Super Wave Pool & sandy beach, Wave Machine Bldg, Private Cabanas,
// Lazy River loop (waterfall curtain, spray arches, cannons, glowing crystal tunnel, 2 docks, 5 bridges),
// Action Pool (lilypads + rope net, climbing/diving wall, basketball hoops), and cascading Onsen Thermal Pools.

import { MAT, PAL, UMBRELLA_CYCLE, CABANA_ROOFS, FLOAT_COLORS } from '../palette.js';
import { VOXEL, MINI, snap } from '../voxel.js';
import { CatmullSpline } from '../math.js';
import { addPalmTree, addShrubCluster, addUmbrellaAndLoungers, addLifeguardChair, addBuntingString } from './environment.js';
import { createLogoCanvas, createCountdownCanvas, createShopSignCanvas } from '../textures.js';

// Helper to push a quad into the continuous water surface mesh
// Vertex layout (9 floats): pos3, normal3, info3 (depth, poolType, flowDirOrPhase)
export class WaterSurfaceMesh {
  constructor() {
    this.data = [];
  }
  quad(p0, p1, p2, p3, depth0, depth1, depth2, depth3, poolType = 3, flowX = 0, flowZ = 0, nx = 0, ny = 1, nz = 0) {
    // 11 floats per vertex: pos3, norm3, depth1, poolType1, flowXZ2, extra1
    const push = (p, d) => {
      this.data.push(p[0], p[1], p[2], nx, ny, nz, d, poolType, flowX, flowZ, 0);
    };
    push(p0, depth0); push(p1, depth1); push(p2, depth2);
    push(p0, depth0); push(p2, depth2); push(p3, depth3);
  }
  flatRect(x0, z0, x1, z1, y, depth, poolType = 3, flowX = 0, flowZ = 0, segsX = 1, segsZ = 1) {
    const dx = (x1 - x0) / segsX;
    const dz = (z1 - z0) / segsZ;
    for (let i = 0; i < segsX; i++) {
      for (let j = 0; j < segsZ; j++) {
        const ax = x0 + i * dx, bx = ax + dx;
        const az = z0 + j * dz, bz = az + dz;
        this.quad(
          [ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az],
          depth, depth, depth, depth, poolType, flowX, flowZ
        );
      }
    }
  }
  flatDisc(cx, cz, radius, y, depth, poolType = 3, segs = 28) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = [cx, y, cz];
      const p1 = [cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius];
      const p2 = [cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius];
      this.data.push(
        p0[0], p0[1], p0[2], 0, 1, 0, depth, poolType, 0, 0, 0,
        p1[0], p1[1], p1[2], 0, 1, 0, depth * 0.6, poolType, 0, 0, 0,
        p2[0], p2[1], p2[2], 0, 1, 0, depth * 0.6, poolType, 0, 0, 0
      );
    }
  }
  toFloat32() {
    return new Float32Array(this.data);
  }
}

export function wavePoolHalfWidth(z) {
  // Fan-shaped: back deep wall Z=-8 -> halfW 20; front beach Z=+28 -> halfW 40
  const t = Math.max(0, Math.min(1, (z - (-8)) / 36));
  return 20 + t * 20;
}

export function wavePoolBottomY(z) {
  // Deep -0.25 at Z=-8 sloping smoothly to beach edge +1.75 at Z=+28
  const t = Math.max(0, Math.min(1, (z - (-8)) / 36));
  return -0.25 + t * 1.9;
}

function addCabana(mesh, cx, y, cz, roofColor, faceSignX = 1) {
  const hw = 2.5, hd = 2.5;
  // Warm wood deck base
  mesh.box(cx - hw, y, cz - hd, cx + hw, y + 0.375, cz + hd, PAL.woodLight, MAT.WOOD, { step: MINI });
  // 4 white corner posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mesh.box(cx + sx * (hw - 0.375) - 0.125, y + 0.375, cz + sz * (hd - 0.375) - 0.125,
        cx + sx * (hw - 0.375) + 0.125, y + 3.5, cz + sz * (hd - 0.375) + 0.125, PAL.white, MAT.GLOSSY, { step: MINI });
    }
  }
  // Stepped pastel canopy roof
  mesh.box(cx - hw - 0.25, y + 3.5, cz - hd - 0.25, cx + hw + 0.25, y + 3.875, cz + hd + 0.25, roofColor, MAT.FABRIC, { step: MINI });
  mesh.box(cx - hw + 0.5, y + 3.875, cz - hd + 0.5, cx + hw - 0.5, y + 4.25, cz + hd - 0.5, PAL.white, MAT.FABRIC, { step: MINI });
  mesh.box(cx - 1.0, y + 4.25, cz - 1.0, cx + 1.0, y + 4.625, cz + 1.0, roofColor, MAT.FABRIC, { step: MINI });
  // White flowing curtains draped along front corners
  for (const sz of [-1, 1]) {
    mesh.box(cx + faceSignX * (hw - 0.375) - 0.125, y + 0.75, cz + sz * (hd - 0.75) - 0.25,
      cx + faceSignX * (hw - 0.375) + 0.125, y + 3.5, cz + sz * (hd - 0.75) + 0.25, PAL.white, MAT.FABRIC, { step: MINI });
  }
  // Loungers & tiny table inside
  mesh.box(cx - 1.0, y + 0.375, cz - 1.5, cx + 1.0, y + 0.875, cz - 0.5, PAL.white, MAT.GLOSSY, { step: MINI });
  mesh.box(cx - 1.0, y + 0.375, cz + 0.5, cx + 1.0, y + 0.875, cz + 1.5, PAL.white, MAT.GLOSSY, { step: MINI });
  mesh.box(cx - 0.875, y + 0.875, cz - 1.375, cx + 0.875, y + 1.0, cz - 0.625, PAL.trimBlue, MAT.FABRIC, { step: MINI });
  mesh.box(cx - 0.875, y + 0.875, cz + 0.625, cx + 0.875, y + 1.0, cz + 1.375, PAL.trimBlue, MAT.FABRIC, { step: MINI });
  mesh.cbox(cx, y + 0.625, cz, 0.75, 0.5, 0.75, PAL.woodMid, MAT.WOOD, { step: MINI });
}

export function buildPoolsAndRiver(mesh, waterMesh, signBatch, rng) {
  const deckY = 2.0;
  const waterY = 1.75;

  // === 0. Large Ocean Bay Water Surface (North & East around island) ===
  waterMesh.flatRect(-640, -640, 640, 128, 0.0, 4.5, 0, 0.15, 0.08, 24, 16);
  waterMesh.flatRect(178, 128, 640, 640, 0.0, 4.5, 0, 0.15, 0.08, 8, 8);
  waterMesh.flatRect(-640, 128, -260, 640, 0.0, 4.5, 0, 0.15, 0.08, 4, 8);

  // Mid-row inner island ground platform carefully split around pools & river:
  // Lazy River outer bounding centerline rectangle: X in [-124, +124], Z in [-24, +52], width 9m (+-4.5m).
  mesh.box(-131, -0.5, -31, -128.5, deckY, 59, PAL.plazaTile, MAT.TILE);
  mesh.box(128.5, -0.5, -31, 131, deckY, 59, PAL.plazaTile, MAT.TILE);
  mesh.box(-131, -0.5, 56.5, 131, deckY, 59, PAL.plazaTile, MAT.TILE);

  // Mid-West band (Action Pool X:-104..-62, Z:8..36 CUT OUT cleanly!)
  mesh.box(-119.5, -0.5, -19.5, -55, deckY, 8, PAL.plazaLight, MAT.TILE);     // North of Action Pool (under Onsen)
  mesh.box(-119.5, -0.5, 36, -55, deckY, 47.5, PAL.plazaLight, MAT.TILE);     // South of Action Pool
  mesh.box(-119.5, -0.5, 8, -104, deckY, 36, PAL.plazaLight, MAT.TILE);       // West of Action Pool
  mesh.box(-62, -0.5, 8, -55, deckY, 36, PAL.plazaLight, MAT.TILE);           // East of Action Pool

  // Center sandy beach & side decks around Wave Pool:
  mesh.box(-55, -0.5, 28, 55, deckY + 0.15, 47.5, PAL.sand, MAT.MATTE);       // Wide cream beach!
  mesh.box(-55, -0.5, -19.5, -40, deckY, 28, PAL.woodLight, MAT.WOOD);        // West cabana wood deck
  mesh.box(40, -0.5, -19.5, 55, deckY, 28, PAL.woodLight, MAT.WOOD);          // East cabana wood deck
  mesh.box(-40, -0.5, -19.5, 40, deckY, -8, PAL.plazaTile, MAT.TILE);         // Behind wave pool wall

  // Mid-East band (Water Coaster End Pool X:76..92, Z:21..33 CUT OUT cleanly!)
  mesh.box(55, -0.5, -19.5, 119.5, deckY, 21, PAL.plazaLight, MAT.TILE);      // North of End Pool
  mesh.box(55, -0.5, 33, 119.5, deckY, 47.5, PAL.plazaLight, MAT.TILE);       // South of End Pool
  mesh.box(55, -0.5, 21, 76, deckY, 33, PAL.plazaLight, MAT.TILE);            // West of End Pool
  mesh.box(92, -0.5, 21, 119.5, deckY, 33, PAL.plazaLight, MAT.TILE);         // East of End Pool

  // === 1. SUPER WAVE POOL (Fan-shaped: Z -8..+28, X ±20 widening to ±40) ===
  const zSteps = 18;
  for (let i = 0; i < zSteps; i++) {
    const z0 = -8 + i * 2.0;
    const z1 = z0 + 2.0;
    const hw0 = wavePoolHalfWidth(z0);
    const hw1 = wavePoolHalfWidth(z1);
    const hw = snap(Math.max(hw0, hw1), 0.5);
    const by0 = wavePoolBottomY(z0);
    const by1 = wavePoolBottomY(z1);
    const by = snap((by0 + by1) * 0.5, VOXEL);

    // Side wing deck filling between fan wall and X=±40
    if (hw < 40) {
      mesh.box(-40, 1.5, z0, -hw, deckY, z1, PAL.plazaTile, MAT.TILE);
      mesh.box(hw, 1.5, z0, 40, deckY, z1, PAL.plazaTile, MAT.TILE);
    }
    // Pool stepped side walls (wet glazed cyan-white tile)
    mesh.box(-hw - 0.5, by, z0, -hw, deckY + 0.125, z1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
    mesh.box(hw, by, z0, hw + 0.5, deckY + 0.125, z1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
    // Pool floor (light turquoise shallow -> saturated azure deep)
    const fCol = z0 > 14 ? PAL.sand : (z0 > 2 ? PAL.poolFloor : PAL.poolFloorDeep);
    mesh.box(-hw, by - 0.5, z0, hw, by, z1, fCol, MAT.TILE, { wet: 1.0, mask: 4 });
    // Crisp white lane/step markers underwater near back wall
    if (i === 1) {
      mesh.box(-hw + 1, by, z0 + 0.5, hw - 1, by + 0.06, z0 + 1.25, PAL.white, MAT.TILE, { noSnap: true, mask: 4 });
    }
    // Wave pool continuous water surface mesh strip (poolType = 1!)
    const d0 = Math.max(0.05, waterY - by0);
    const d1 = Math.max(0.05, waterY - by1);
    waterMesh.quad(
      [-hw1, waterY, z1], [hw1, waterY, z1], [hw0, waterY, z0], [-hw0, waterY, z0],
      d1, d1, d0, d0, 1, 0, 1
    );
  }
  // Subdivide wave pool water surface along X/Z for crisp smooth rolling waves!
  // Wait: remove the coarse strips above? Better: clear waterMesh last strips wasn't done — let's do high-res directly!
  // Reset just the last zSteps*6*11 floats:
  waterMesh.data.length -= zSteps * 6 * 11;
  const xSegs = 22;
  for (let i = 0; i < zSteps; i++) {
    const z0 = -8 + i * 2.0;
    const z1 = z0 + 2.0;
    const hw0 = wavePoolHalfWidth(z0);
    const hw1 = wavePoolHalfWidth(z1);
    const by0 = wavePoolBottomY(z0);
    const by1 = wavePoolBottomY(z1);
    const d0 = Math.max(0.05, waterY - by0);
    const d1 = Math.max(0.05, waterY - by1);
    for (let j = 0; j < xSegs; j++) {
      const f0 = -1 + (j / xSegs) * 2;
      const f1 = -1 + ((j + 1) / xSegs) * 2;
      waterMesh.quad(
        [hw1 * f0, waterY, z1], [hw1 * f1, waterY, z1],
        [hw0 * f1, waterY, z0], [hw0 * f0, waterY, z0],
        d1, d1, d0, d0, 1, 0, 1
      );
    }
  }
  // Pool back wall & wave-gate vents
  mesh.box(-20.5, -0.5, -8.5, 20.5, deckY + 0.125, -8.0, PAL.poolWall, MAT.TILE, { wet: 0.7 });
  for (let vx = -16; vx <= 16; vx += 4) {
    mesh.box(vx - 1.25, 0.25, -8.0, vx + 1.25, 1.5, -7.75, PAL.navyAccent, MAT.METAL, { wet: 1.0 });
  }
  // Shallow beach gentle sand slope meeting wave pool front edge (Z: 28..31)
  mesh.box(-40, 1.625, 27.5, 40, 2.0, 29.0, PAL.sandWet, MAT.MATTE, { wet: 0.85, step: MINI });
  mesh.box(-41, 1.875, 29.0, 41, 2.15, 31.0, PAL.sand, MAT.MATTE, { wet: 0.25, step: MINI });

  // Floating zone buoy lines inside wave pool
  for (const bz of [4, 16]) {
    const hw = wavePoolHalfWidth(bz) - 1.2;
    const count = 18;
    for (let i = 0; i <= count; i++) {
      const bx = -hw + (i / count) * hw * 2;
      mesh.cbox(bx, waterY + 0.12, bz, 0.45, 0.3, 0.45, i % 2 === 0 ? PAL.lemon : PAL.white, MAT.GLOSSY, { step: MINI, noSnap: true });
    }
  }

  // Beach umbrellas & loungers in crisp alternating rows
  let uIdx = 0;
  for (let row = 0; row < 2; row++) {
    const uz = row === 0 ? 35.0 : 41.5;
    for (let ux = -30; ux <= 30; ux += 10) {
      if (Math.abs(ux) < 4) continue; // Keep central sightline clear!
      addUmbrellaAndLoungers(mesh, ux, 2.15, uz, UMBRELLA_CYCLE[uIdx % UMBRELLA_CYCLE.length], -1, rng);
      uIdx++;
    }
  }
  // Two lifeguard towers flanking the beach
  addLifeguardChair(mesh, -38, 2.15, 33, -1);
  addLifeguardChair(mesh, 38, 2.15, 33, -1);

  // Wave Machine Building (Z: -15.5..-8.5, X: -18..+18)
  mesh.box(-18, deckY, -15.5, 18, deckY + 9.0, -8.5, PAL.white, MAT.GLOSSY);
  mesh.box(-18.75, deckY + 9.0, -16.25, 18.75, deckY + 10.25, -7.75, PAL.skyBlue, MAT.GLOSSY);
  mesh.box(-13, deckY + 10.25, -14.75, 13, deckY + 11.75, -9.25, PAL.skyLight, MAT.GLOSSY);
  // Decorative fluted wave facade fins
  for (const sx of [-15, -11, 11, 15]) {
    mesh.box(sx - 0.75, deckY + 0.5, -8.5, sx + 0.75, deckY + 8.5, -7.75, PAL.skyLight, MAT.GLOSSY);
  }
  // Giant Logo emblem & LIVE Wave Countdown Display on Wave Machine facade (+Z facing pool!)
  const logoCanvas = createLogoCanvas();
  signBatch.add(-6.8, deckY + 5.0, -8.38, 6.2, 6.2, '+Z', logoCanvas, { emissive: 0.08 });
  const countdownCanvas = createCountdownCanvas();
  signBatch.add(5.0, deckY + 4.8, -8.38, 9.6, 4.8, '+Z', countdownCanvas, { emissive: 0.45, dynamicId: 'waveCountdown' });
  // Colorful triangular bunting across roof top
  addBuntingString(mesh, [-17, deckY + 11.0, -8.0], [0, deckY + 13.0, -8.0], 0.8, 12);
  addBuntingString(mesh, [0, deckY + 13.0, -8.0], [17, deckY + 11.0, -8.0], 0.8, 12);
  // Rooftop light beacon poles
  for (const lx of [-17, 17]) {
    mesh.box(lx - 0.25, deckY + 10.25, -8.25, lx + 0.25, deckY + 12.25, -7.75, PAL.white, MAT.METAL);
    mesh.cbox(lx, deckY + 12.5, -8.0, 0.75, 0.75, 0.75, PAL.lemon, MAT.EMISSIVE, { emissive: 0.9 });
  }

  // === 2. PRIVATE CABANAS (Flanking wave pool & back-beach corners) ===
  for (let i = 0; i < 4; i++) {
    const cz = -2 + i * 7.8;
    addCabana(mesh, -49.5, deckY, cz, CABANA_ROOFS[i % CABANA_ROOFS.length], 1);
    addCabana(mesh, 49.5, deckY, cz, CABANA_ROOFS[(i + 2) % CABANA_ROOFS.length], -1);
  }
  for (const [bx, bz, c] of [
    [-46, 39, CABANA_ROOFS[0]], [-39, 43, CABANA_ROOFS[2]],
    [46, 39, CABANA_ROOFS[1]], [39, 43, CABANA_ROOFS[3]],
  ]) {
    addCabana(mesh, bx, deckY + 0.15, bz, c, bx < 0 ? 1 : -1);
  }

  // === 3. LAZY RIVER LOOP (X: ±124, Z: -24..+52, width 9m -> ±4.5m) ===
  const rFloor = 0.75;
  const rHalf = 4.5;
  // South channel (Z: 47.5..56.5, flow +X West -> East)
  mesh.box(-128.5, rFloor - 0.5, 47.5, 128.5, rFloor, 56.5, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(-128.5, rFloor, 47.0, 128.5, deckY, 47.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  mesh.box(-128.5, rFloor, 56.5, 128.5, deckY, 57.0, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  waterMesh.flatRect(-124, 47.5, 124, 56.5, waterY, 1.0, 2, 1, 0, 24, 2);

  // North channel (Z: -28.5..-19.5, flow -X East -> West)
  mesh.box(-128.5, rFloor - 0.5, -28.5, 128.5, rFloor, -19.5, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(-128.5, rFloor, -29.0, 128.5, deckY, -28.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  mesh.box(-128.5, rFloor, -19.5, 128.5, deckY, -19.0, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  waterMesh.flatRect(-124, -28.5, 124, -19.5, waterY, 1.0, 2, -1, 0, 24, 2);

  // East channel (X: 119.5..128.5, flow -Z South -> North)
  mesh.box(119.5, rFloor - 0.5, -19.5, 128.5, rFloor, 47.5, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(119.0, rFloor, -19.5, 119.5, deckY, 47.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  mesh.box(128.5, rFloor, -19.5, 129.0, deckY, 47.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  waterMesh.flatRect(119.5, -19.5, 128.5, 47.5, waterY, 1.0, 2, 0, -1, 2, 16);

  // West channel (X: -128.5..-119.5, flow +Z North -> South)
  mesh.box(-128.5, rFloor - 0.5, -19.5, -119.5, rFloor, 47.5, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(-129.0, rFloor, -19.5, -128.5, deckY, 47.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  mesh.box(-119.5, rFloor, -19.5, -119.0, deckY, 47.5, PAL.poolWall, MAT.TILE, { wet: 0.65 });
  waterMesh.flatRect(-128.5, -19.5, -119.5, 47.5, waterY, 1.0, 2, 0, 1, 2, 16);

  // Corner pool water patches
  waterMesh.flatRect(119.5, 47.5, 128.5, 56.5, waterY, 1.0, 2, 0.7, -0.7, 2, 2);
  waterMesh.flatRect(119.5, -28.5, 128.5, -19.5, waterY, 1.0, 2, -0.7, -0.7, 2, 2);
  waterMesh.flatRect(-128.5, -28.5, -119.5, -19.5, waterY, 1.0, 2, -0.7, 0.7, 2, 2);
  waterMesh.flatRect(-128.5, 47.5, -119.5, 56.5, waterY, 1.0, 2, 0.7, 0.7, 2, 2);

  // Build exact Lazy River spline path for animated tubes!
  const riverSpline = new CatmullSpline([
    [-108, waterY + 0.1, 52],
    [-40, waterY + 0.1, 52],
    [40, waterY + 0.1, 52],
    [108, waterY + 0.1, 52],
    [124, waterY + 0.1, 44],
    [124, waterY + 0.1, 14],
    [124, waterY + 0.1, -16],
    [108, waterY + 0.1, -24],
    [40, waterY + 0.1, -24],
    [-40, waterY + 0.1, -24],
    [-108, waterY + 0.1, -24],
    [-124, waterY + 0.1, -16],
    [-124, waterY + 0.1, 14],
    [-124, waterY + 0.1, 44],
  ], true, 24);

  // --- River Feature A: Glowing Crystal Mountain Tunnel (X: -16..+16, Z: -24) ---
  mesh.box(-17, deckY, -29.75, 17, 7.75, -28.0, PAL.rockMid, MAT.ROCK);
  mesh.box(-17, deckY, -20.0, 17, 7.75, -18.25, PAL.rockMid, MAT.ROCK);
  mesh.box(-17.5, 7.25, -30.5, 17.5, 9.75, -17.5, PAL.rockLight, MAT.ROCK);
  mesh.box(-15, 9.75, -28.5, 15, 11.25, -19.5, PAL.grassMid, MAT.MATTE);
  // Decorative tunnel portal rock arches
  for (const px of [-17.5, 17.5]) {
    mesh.box(px - 0.75, 6.25, -28.5, px + 0.75, 8.25, -19.5, PAL.rockDark, MAT.ROCK, { wet: 0.45 });
  }
  // Glowing crystals & neon light strips inside the tunnel ceiling & walls!
  const crysCols = [PAL.crystalCyan, PAL.crystalPink, PAL.crystalYel, PAL.mint];
  for (let cx = -13; cx <= 13; cx += 4.5) {
    const cc = crysCols[Math.abs(Math.round(cx)) % crysCols.length];
    mesh.box(cx - 0.25, 6.75, -27.5, cx + 0.25, 7.25, -20.5, cc, MAT.EMISSIVE, { emissive: 1.25 });
    mesh.box(cx - 0.5, 2.75, -28.0, cx + 0.5, 4.25, -27.25, cc, MAT.EMISSIVE, { emissive: 1.15 });
    mesh.box(cx - 0.5, 2.75, -20.75, cx + 0.5, 4.25, -20.0, cc, MAT.EMISSIVE, { emissive: 1.15 });
  }
  // --- Bridge #4: Mountain Road Overpass crossing over tunnel ---
  mesh.box(-15, 11.25, -26.5, 15, 11.75, -21.5, PAL.plazaTile, MAT.TILE);
  for (let rx = -14; rx <= 14; rx += 3.5) {
    mesh.box(rx - 0.125, 11.75, -26.5, rx + 0.125, 13.0, -26.25, PAL.white, MAT.METAL, { step: MINI });
    mesh.box(rx - 0.125, 11.75, -21.75, rx + 0.125, 13.0, -21.5, PAL.white, MAT.METAL, { step: MINI });
  }

  // --- River Feature B: Rock Cliff Waterfall Curtain (X: -48..-34, Z: -24) ---
  mesh.box(-49, deckY, -30.5, -33, 9.5, -28.0, PAL.rockMid, MAT.ROCK, { wet: 0.7 });
  mesh.box(-48, 9.5, -31.5, -34, 11.25, -26.0, PAL.rockLight, MAT.ROCK, { wet: 0.5 });
  // Arch ledge overhanging the river slightly so curtain falls cleanly in front of floating tubes!
  mesh.box(-47, 8.75, -27.0, -35, 10.25, -19.25, PAL.rockDark, MAT.ROCK, { wet: 0.85 });
  mesh.box(-47, 10.25, -27.0, -35, 11.0, -20.0, PAL.grassMid, MAT.MATTE);

  // --- River Feature C: Spray Arches along East channel (X: 124, Z: 2..24) ---
  for (const az of [2, 12, 22]) {
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      const ax = 124 + Math.cos(a) * 5.1;
      const ay = deckY + Math.sin(a) * 4.8;
      mesh.cbox(ax, ay, az, 0.75, 0.75, 0.75, i % 2 === 0 ? PAL.skyBlue : PAL.white, MAT.GLOSSY);
    }
  }

  // --- River Feature D: Water Cannons on banks ---
  const cannonSpots = [
    [-46, deckY, 46.2, 1], [46, deckY, 46.2, 1], [118.2, deckY, 32, 0],
  ];
  for (const [cx, cy, cz, dir] of cannonSpots) {
    mesh.cbox(cx, cy + 0.75, cz, 0.75, 1.5, 0.75, PAL.white, MAT.METAL);
    mesh.cbox(cx + (dir === 0 ? 0.6 : 0), cy + 1.5, cz + (dir === 1 ? 0.6 : 0), dir === 0 ? 1.5 : 0.6, 0.5, dir === 1 ? 1.5 : 0.6, PAL.lemon, MAT.GLOSSY);
  }

  // --- River Feature E: Lush Tropical Canopy Bend (West channel X: -124, Z: -10..+36) ---
  for (let tz = -10; tz <= 36; tz += 9) {
    addPalmTree(mesh, -130.5, deckY, tz, rng, 0.95, 0.05);
    addShrubCluster(mesh, -130.5, deckY, tz + 4.5, rng, 1.8);
    if (tz % 18 === 0) addPalmTree(mesh, -117.5, deckY, tz, rng, 0.85, Math.PI);
  }

  // --- 2 River Docks (West & East south bank) ---
  for (const dx of [-52, 52]) {
    mesh.box(dx - 4.0, 1.5, 43.0, dx + 4.0, deckY + 0.125, 47.75, PAL.woodLight, MAT.WOOD);
    // Steps dipping into lazy river
    mesh.box(dx - 2.0, 1.375, 47.75, dx + 2.0, 1.75, 48.5, PAL.woodMid, MAT.WOOD, { wet: 0.75, step: MINI });
    mesh.box(dx - 2.0, 1.0, 48.5, dx + 2.0, 1.375, 49.25, PAL.woodDark, MAT.WOOD, { wet: 0.95, step: MINI });
    // Handrail & swim-ring storage rack
    mesh.box(dx - 2.125, 1.5, 47.0, dx - 1.875, 3.0, 47.25, PAL.white, MAT.METAL, { step: MINI });
    mesh.box(dx + 1.875, 1.5, 47.0, dx + 2.125, 3.0, 47.25, PAL.white, MAT.METAL, { step: MINI });
    // Swim-ring rack stocked with bright rings
    mesh.box(dx - 3.75, deckY, 43.5, dx - 2.75, deckY + 2.25, 44.5, PAL.white, MAT.METAL);
    for (let k = 0; k < 4; k++) {
      mesh.cbox(dx - 3.25, deckY + 0.4 + k * 0.4, 44.0, 1.35, 0.35, 1.35, FLOAT_COLORS[k % FLOAT_COLORS.length], MAT.GLOSSY, { step: MINI });
    }
  }

  // --- 5 DISTINCT BRIDGES OVER LAZY RIVER ---
  // Bridge #1: Wide Main Entrance Bridge (X: -8.5..+8.5, Z: 46..60)
  mesh.box(-8.5, 2.75, 46.0, 8.5, 3.25, 60.0, PAL.white, MAT.TILE);
  mesh.box(-7.5, 3.25, 46.0, 7.5, 3.3, 60.0, PAL.trimBlue, MAT.TILE, { noSnap: true, mask: 4 });
  for (const sx of [-8.25, 8.25]) {
    mesh.box(sx - 0.375, 3.25, 46.5, sx + 0.375, 4.5, 59.5, PAL.white, MAT.GLOSSY);
    mesh.box(sx - 0.5, 4.5, 46.5, sx + 0.5, 4.75, 59.5, PAL.skyBlue, MAT.GLOSSY);
    for (const lz of [47.5, 52.0, 56.5]) {
      mesh.box(sx - 0.375, 4.75, lz - 0.375, sx + 0.375, 6.0, lz + 0.375, PAL.white, MAT.METAL);
      mesh.cbox(sx, 6.25, lz, 0.75, 0.75, 0.75, PAL.lemon, MAT.EMISSIVE, { emissive: 0.55 });
    }
  }
  // Gentle ramp down from main bridge (Y=3.25, Z=46) to beach (Y=2.15, Z=42.5)
  for (let i = 0; i < 4; i++) {
    mesh.box(-8.0, 2.0, 45.25 - i * 0.75, 8.0, 3.0 - i * 0.25, 46.0 - i * 0.75, PAL.whiteSoft, MAT.TILE);
  }

  // Bridge #2: Warm Wooden Footbridge (X: -72, Z: 46..59)
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const arch = Math.sin(t * Math.PI) * 1.45;
    const bz = 46 + i * 1.0;
    mesh.box(-75.25, 2.4 + arch, bz, -68.75, 2.85 + arch, bz + 0.9, i % 2 === 0 ? PAL.woodLight : PAL.woodMid, MAT.WOOD);
    if (i % 2 === 0) {
      mesh.box(-75.25, 2.85 + arch, bz + 0.25, -74.75, 4.0 + arch, bz + 0.65, PAL.woodDark, MAT.WOOD, { step: MINI });
      mesh.box(-69.25, 2.85 + arch, bz + 0.25, -68.75, 4.0 + arch, bz + 0.65, PAL.woodDark, MAT.WOOD, { step: MINI });
    }
  }
  mesh.box(-75.1, 3.8, 47.0, -74.9, 4.1, 58.0, PAL.woodLight, MAT.WOOD, { step: MINI, noSnap: true });
  mesh.box(-69.1, 3.8, 47.0, -68.9, 4.1, 58.0, PAL.woodLight, MAT.WOOD, { step: MINI, noSnap: true });

  // Bridge #3: Sky-Blue High Arch Bridge (X: +72, Z: 46..59)
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const arch = Math.sin(t * Math.PI) * 2.9;
    const bz = 46 + i * 0.9;
    mesh.box(68.25, 2.5 + arch, bz, 75.75, 3.05 + arch, bz + 0.88, PAL.white, MAT.GLOSSY);
    mesh.box(68.0, 3.05 + arch, bz, 68.5, 4.35 + arch, bz + 0.88, PAL.skyBlue, MAT.GLOSSY);
    mesh.box(75.5, 3.05 + arch, bz, 76.0, 4.35 + arch, bz + 0.88, PAL.skyBlue, MAT.GLOSSY);
  }
  // Bridge #5: West Tropical Log Footbridge (X: -130..-118, Z: +12)
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const arch = Math.sin(t * Math.PI) * 1.1;
    const bx = -130 + i * 1.0;
    mesh.box(bx, 2.25 + arch, 10.0, bx + 0.9, 2.65 + arch, 14.0, PAL.woodMid, MAT.WOOD);
  }

  // === 4. ACTION POOL (Mid-West: X -104..-62, Z +8..+36) ===
  const apX0 = -104, apX1 = -62, apZ0 = 8, apZ1 = 36;
  const apFloor = 0.25;
  mesh.box(apX0, apFloor - 0.5, apZ0, apX1, apFloor, apZ1, PAL.poolFloor, MAT.TILE, { wet: 1.0, mask: 4 });
  mesh.box(apX0 - 0.5, apFloor, apZ0 - 0.5, apX1 + 0.5, deckY + 0.125, apZ0, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(apX0 - 0.5, apFloor, apZ1, apX1 + 0.5, deckY + 0.125, apZ1 + 0.5, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(apX0 - 0.5, apFloor, apZ0, apX0, deckY + 0.125, apZ1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  mesh.box(apX1, apFloor, apZ0, apX1 + 0.5, deckY + 0.125, apZ1, PAL.poolWall, MAT.TILE, { wet: 0.75 });
  waterMesh.flatRect(apX0, apZ0, apX1, apZ1, waterY, 1.5, 3, 0, 0, 8, 6);

  // Lilypad Stepping Pads (浮板跳跳) across center of Action Pool + overhead climbing rope net
  const pads = [
    [-93, 22], [-88, 20], [-83, 23], [-78, 20], [-73, 22], [-68, 21],
  ];
  for (const [px, pz] of pads) {
    mesh.disc(px, waterY - 0.08, pz, 1.5, 0.28, PAL.mint, MAT.GLOSSY, { step: MINI });
    mesh.disc(px, waterY + 0.15, pz, 0.9, 0.125, PAL.lemonSoft, MAT.GLOSSY, { step: MINI });
  }
  // Overhead steel frame & grid rope net
  for (const px of [-96, -66]) {
    for (const pz of [18, 26]) {
      mesh.box(px - 0.25, deckY, pz - 0.25, px + 0.25, deckY + 4.75, pz + 0.25, PAL.skyBlue, MAT.METAL);
    }
  }
  mesh.box(-96.25, deckY + 4.5, 17.75, -65.75, deckY + 4.875, 18.25, PAL.white, MAT.METAL);
  mesh.box(-96.25, deckY + 4.5, 25.75, -65.75, deckY + 4.875, 26.25, PAL.white, MAT.METAL);
  for (let rx = -94; rx <= -68; rx += 2.5) {
    mesh.box(rx - 0.06, deckY + 4.6, 18.0, rx + 0.06, deckY + 4.72, 26.0, PAL.lemon, MAT.FABRIC, { step: MINI, noSnap: true });
  }
  for (let rz = 19.5; rz <= 24.5; rz += 2.5) {
    mesh.box(-96, deckY + 4.6, rz - 0.06, -66, deckY + 4.72, rz + 0.06, PAL.lemon, MAT.FABRIC, { step: MINI, noSnap: true });
  }

  // Overhanging Climbing & Diving Wall (攀岩跳水) along West edge of Action Pool
  mesh.box(apX0 - 4.0, deckY, 13, apX0 - 1.0, deckY + 7.25, 23, PAL.rockMid, MAT.ROCK, { wet: 0.3 });
  // Slight forward overhang over water
  mesh.box(apX0 - 1.0, deckY + 4.0, 14, apX0 + 1.25, deckY + 7.5, 22, PAL.rockLight, MAT.ROCK, { wet: 0.4 });
  const holdCols = [PAL.pink, PAL.lemon, PAL.skyBlue, PAL.mint, PAL.coral];
  for (let hy = 0; hy < 6; hy++) {
    for (let hz = 14.5; hz <= 21.5; hz += 1.75) {
      const ox = hy >= 3 ? apX0 + 1.25 : apX0 - 1.0;
      const cc = holdCols[(hy + Math.round(hz)) % holdCols.length];
      mesh.cbox(ox + 0.125, deckY + 1.2 + hy * 1.0, hz + (hy % 2) * 0.4, 0.3, 0.3, 0.4, cc, MAT.GLOSSY, { step: MINI, noSnap: true });
    }
  }

  // Two Water Basketball Hoops
  for (const hx of [-96, -70]) {
    mesh.box(hx - 0.25, deckY, apZ0 - 1.25, hx + 0.25, deckY + 3.25, apZ0 - 0.75, PAL.white, MAT.METAL);
    mesh.box(hx - 1.25, deckY + 2.5, apZ0 + 0.25, hx + 1.25, deckY + 4.0, apZ0 + 0.5, PAL.white, MAT.GLOSSY);
    mesh.box(hx - 0.5, deckY + 2.75, apZ0 + 0.5, hx + 0.5, deckY + 2.9, apZ0 + 1.35, PAL.coral, MAT.METAL, { step: MINI, noSnap: true });
  }
  addLifeguardChair(mesh, -61, deckY, 34, 0);

  // === 5. ONSEN / THERMAL CASCADING POOLS (Mid-West Back: X -98..-64, Z -14..+2) ===
  // Warm wood deck surround
  mesh.box(-104, deckY, -16, -60, deckY + 0.375, 4, PAL.woodLight, MAT.WOOD);
  // Three terraced circular pools descending east-to-west/south
  const onsenPools = [
    { cx: -92, cz: -8, r: 5.5, y: 4.1, wy: 4.46 },
    { cx: -81, cz: -6, r: 6.2, y: 3.45, wy: 3.81 },
    { cx: -70, cz: -5, r: 5.8, y: 2.85, wy: 3.21 },
  ];
  for (const op of onsenPools) {
    mesh.disc(op.cx, deckY, op.cz, op.r + 0.85, op.y - deckY, PAL.rockLight, MAT.ROCK, { wet: 0.45 });
    // Stepped voxel stone coping rim holding elevated turquoise thermal water!
    const rimSegs = 28;
    for (let s = 0; s < rimSegs; s++) {
      const a = (s / rimSegs) * Math.PI * 2;
      mesh.cbox(op.cx + Math.cos(a) * (op.r + 0.25), op.y + 0.25, op.cz + Math.sin(a) * (op.r + 0.25), 1.35, 0.55, 1.35, PAL.rockMid, MAT.ROCK, { wet: 0.65 });
    }
    mesh.disc(op.cx, op.y - 0.125, op.cz, op.r - 0.05, 0.18, PAL.poolFloor, MAT.TILE, { wet: 1.0 });
    waterMesh.flatDisc(op.cx, op.cz, op.r - 0.05, op.y + 0.36, 0.45, 3, 24);
  }
  // Privacy bamboo/tropical hedges & wooden loungers
  for (let hz = -15; hz <= 2; hz += 3.5) {
    addShrubCluster(mesh, -103, deckY + 0.375, hz, rng, 1.4);
  }
  addUmbrellaAndLoungers(mesh, -63.5, deckY + 0.375, 1.5, PAL.mintSoft, 1, rng);
  addUmbrellaAndLoungers(mesh, -95.0, deckY + 0.375, 1.5, PAL.pinkSoft, 1, rng);

  // Mid-East Surf area signpost
  const surfSign = createShopSignCanvas('SF', '冲浪模拟 · 过山车', 'FLOW RIDER & COASTER', '#41DFB1');
  signBatch.add(59, deckY + 4.4, 42, 7.6, 2.3, '+Z', surfSign);
  mesh.box(58.75, deckY, 41.75, 59.25, deckY + 3.4, 42.25, PAL.white, MAT.METAL);

  // First aid & drinking fountain kiosk between Action Pool & River
  mesh.box(-112, deckY, 34, -106, deckY + 3.25, 39, PAL.white, MAT.GLOSSY);
  mesh.box(-112.5, deckY + 3.25, 33.5, -105.5, deckY + 3.75, 39.5, PAL.redLife, MAT.GLOSSY);
  const aidSign = createShopSignCanvas('+', '急救站 · 饮水点', 'FIRST AID & WATER', '#FF5B63');
  signBatch.add(-109, deckY + 4.5, 39.2, 5.2, 1.6, '+Z', aidSign);

  // Decorative palms around mid-row green gaps
  addPalmTree(mesh, -58, deckY, 42, rng, 0.9, 0.4);
  addPalmTree(mesh, 58, deckY, 36, rng, 0.95, 2.7);
  addPalmTree(mesh, -109, deckY, 4, rng, 1.0, 0.2);
  addPalmTree(mesh, -61, deckY, -14, rng, 0.9, 1.8);

  return {
    riverSpline,
    onsenPools,
    waterfallCurtain: { x0: -46.5, x1: -35.5, yTop: 9.25, yBot: waterY, z: -20.5 },
    sprayArches: [2, 12, 22].map((az) => ({ x: 124, y: deckY + 4.5, z: az })),
    waterCannons: [
      { pos: [-46, deckY + 1.6, 47.0], vel: [0, 4.5, 6.2] },
      { pos: [46, deckY + 1.6, 47.0], vel: [0, 4.2, 6.0] },
      { pos: [119.2, deckY + 1.6, 32], vel: [6.4, 4.0, 0] },
    ],
  };
}
