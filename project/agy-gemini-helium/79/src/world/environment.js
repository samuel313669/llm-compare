// Surrounding environment, terrain slabs, ocean shore, hills, coastal skyline,
// tree-lined entrance avenue, perimeter fence, voxel palms, shrubs, flowers, and sea vessels.

import { MAT, PAL, rgbTint } from '../palette.js';
import { mulberry32, fbm2 } from '../math.js';
import { VOXEL, MINI, snap } from '../voxel.js';

export function addPalmTree(mesh, x, y, z, rng, scale = 1.0, leanDir = 0) {
  const h = snap((8.5 + rng() * 5.0) * scale, VOXEL);
  const lx = Math.cos(leanDir) * (0.9 + rng() * 1.1) * scale;
  const lz = Math.sin(leanDir) * (0.9 + rng() * 1.1) * scale;
  const segs = Math.max(8, Math.round(h / 1.0));
  let tx = x, ty = y, tz = z;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const curve = t * t;
    const sx = snap(x + lx * curve, VOXEL);
    const sz = snap(z + lz * curve, VOXEL);
    const sy0 = snap(y + t * h, VOXEL);
    const sy1 = snap(y + ((i + 1) / segs) * h, VOXEL);
    const r = t < 0.16 ? 0.5 : 0.375;
    const col = (i % 2 === 0) ? PAL.trunkLight : PAL.trunkDark;
    mesh.box(sx - r, sy0, sz - r, sx + r, sy1, sz + r, col, MAT.WOOD, { aoBottom: 0.9, aoTop: 1.0 });
    tx = sx; ty = sy1; tz = sz;
  }

  // Coconuts tucked under the crown
  const cocoCol = rgbTint(PAL.trunkDark, 0.72);
  mesh.box(tx - 0.5, ty - 0.75, tz - 0.25, tx - 0.25, ty - 0.25, tz + 0.25, cocoCol, MAT.MATTE);
  mesh.box(tx + 0.25, ty - 0.75, tz - 0.25, tx + 0.5, ty - 0.25, tz + 0.25, cocoCol, MAT.MATTE);

  // Voxel palm crown core
  mesh.cbox(tx, ty + 0.25, tz, 1.25, 0.75, 1.25, PAL.palmDark, MAT.FOLIAGE);

  // 7 arching stepped voxel fronds (sway gently via MAT.FOLIAGE in shader!)
  const fronds = 7;
  const baseAng = rng() * Math.PI * 2;
  for (let f = 0; f < fronds; f++) {
    const ang = baseAng + (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const reach = (3.4 + rng() * 1.2) * scale;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const dist = u * reach;
      const droop = (u * u * 2.2 - Math.sin(u * Math.PI) * 0.95) * scale;
      const fx = snap(tx + ca * dist, VOXEL);
      const fy = snap(ty + 0.25 - droop, VOXEL);
      const fz = snap(tz + sa * dist, VOXEL);
      const w = u < 0.7 ? 0.75 : 0.5;
      const col = u < 0.35 ? PAL.palmDark : u < 0.75 ? PAL.palmMid : PAL.palmLight;
      mesh.cbox(fx, fy, fz, w, 0.25, w, col, MAT.FOLIAGE, { ao: 0.96 });
      if (s === 2 || s === 3 || s === 4) {
        const px = -sa * 0.55;
        const pz = ca * 0.55;
        mesh.cbox(snap(fx + px, VOXEL), fy - 0.25, snap(fz + pz, VOXEL), 0.5, 0.25, 0.5, col, MAT.FOLIAGE);
        mesh.cbox(snap(fx - px, VOXEL), fy - 0.25, snap(fz - pz, VOXEL), 0.5, 0.25, 0.5, col, MAT.FOLIAGE);
      }
    }
  }
}

export function addShrubCluster(mesh, x, y, z, rng, radius = 1.5) {
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const ox = (rng() - 0.5) * radius * 1.1;
    const oz = (rng() - 0.5) * radius * 1.1;
    const s = snap((0.75 + rng() * 0.9) * radius * 0.7, VOXEL);
    const col = i === 0 ? PAL.grassDark : (rng() > 0.45 ? PAL.grassMid : PAL.grassLight);
    mesh.box(x + ox - s, y, z + oz - s, x + ox + s, y + s * 0.95, z + oz + s, col, MAT.FOLIAGE, { aoBottom: 0.82 });
    mesh.box(x + ox - s * 0.65, y + s * 0.85, z + oz - s * 0.65, x + ox + s * 0.65, y + s * 1.45, z + oz + s * 0.65, PAL.grassLight, MAT.FOLIAGE);
    if (rng() > 0.48) {
      const fCols = [PAL.flowerPink, PAL.flowerYel, PAL.flowerWhite, PAL.flowerLav];
      const fc = fCols[Math.floor(rng() * fCols.length)];
      mesh.miniBox(x + ox - 0.125, y + s * 1.45, z + oz - 0.125, x + ox + 0.125, y + s * 1.45 + 0.25, z + oz + 0.125, fc, MAT.FOLIAGE);
    }
  }
}

export function addFlowerBed(mesh, x0, y, z0, x1, z1, rng) {
  // White stone curb around planter
  mesh.box(x0, y, z0, x1, y + 0.5, z1, PAL.white, MAT.TILE);
  mesh.box(x0 + 0.5, y + 0.25, z0 + 0.5, x1 - 0.5, y + 0.75, z1 - 0.5, PAL.grassMid, MAT.MATTE);
  const fCols = [PAL.flowerPink, PAL.flowerYel, PAL.flowerWhite, PAL.flowerLav];
  const count = Math.min(36, Math.max(6, Math.floor((x1 - x0) * (z1 - z0) * 0.55)));
  for (let i = 0; i < count; i++) {
    const fx = x0 + 0.75 + rng() * Math.max(0.5, x1 - x0 - 1.5);
    const fz = z0 + 0.75 + rng() * Math.max(0.5, z1 - z0 - 1.5);
    const c = fCols[i % fCols.length];
    mesh.miniBox(fx - 0.125, y + 0.75, fz - 0.125, fx + 0.125, y + 1.0, fz + 0.125, c, MAT.FOLIAGE);
  }
}

export function addUmbrellaAndLoungers(mesh, x, y, z, color, facingZ = -1, rng = null) {
  // Umbrella pole
  mesh.box(x - 0.125, y, z - 0.125, x + 0.125, y + 2.5, z + 0.125, PAL.white, MAT.METAL, { step: MINI });
  // Stepped voxel umbrella canopy (alternating wedges w/ white)
  const canopy = [
    { r: 2.0, h: 0.25, dy: 2.25 },
    { r: 1.5, h: 0.25, dy: 2.5 },
    { r: 0.75, h: 0.25, dy: 2.75 },
  ];
  for (const tier of canopy) {
    mesh.cbox(x, y + tier.dy + tier.h * 0.5, z, tier.r * 2, tier.h, tier.r * 2, color, MAT.FABRIC, { aoBottom: 0.88 });
    // White stripe cross accent on outer tier
    if (tier.r >= 1.5) {
      mesh.cbox(x, y + tier.dy + tier.h * 0.5 + 0.01, z, tier.r * 2 + 0.02, tier.h, 0.5, PAL.white, MAT.FABRIC, { noSnap: true, step: VOXEL });
      mesh.cbox(x, y + tier.dy + tier.h * 0.5 + 0.01, z, 0.5, tier.h, tier.r * 2 + 0.02, PAL.white, MAT.FABRIC, { noSnap: true, step: VOXEL });
    }
  }
  mesh.miniBox(x - 0.125, y + 3.0, z - 0.125, x + 0.125, y + 3.25, z + 0.125, PAL.lemon, MAT.MATTE);

  // Pair of loungers flanking umbrella
  for (const side of [-1, 1]) {
    const lx = x + side * 1.65;
    const lz = z + facingZ * 0.65;
    mesh.box(lx - 0.5, y, lz - 1.0, lx + 0.5, y + 0.5, lz + 1.0, PAL.white, MAT.GLOSSY);
    mesh.box(lx - 0.375, y + 0.5, lz - 0.875, lx + 0.375, y + 0.625, lz + 0.875, PAL.trimBlue, MAT.FABRIC, { step: MINI });
    // Raised backrest
    const bz = facingZ < 0 ? lz + 0.65 : lz - 0.65;
    mesh.box(lx - 0.5, y + 0.5, bz - 0.25, lx + 0.5, y + 1.125, bz + 0.25, PAL.white, MAT.GLOSSY, { step: MINI });
  }
  if (rng && rng() > 0.5) {
    // Little side table
    mesh.cbox(x, y + 0.375, z + facingZ * 0.65, 0.625, 0.5, 0.625, PAL.white, MAT.GLOSSY, { step: MINI });
  }
}

export function addLifeguardChair(mesh, x, y, z, faceZ = -1) {
  // 4 splayed legs approximated in crisp stepped white voxels
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      mesh.box(x + sx * 0.75 - 0.125, y, z + sz * 0.75 - 0.125, x + sx * 0.75 + 0.125, y + 2.75, z + sz * 0.75 + 0.125, PAL.white, MAT.GLOSSY);
    }
  }
  // Cross braces
  mesh.box(x - 0.875, y + 1.25, z - 0.875, x + 0.875, y + 1.5, z + 0.875, PAL.skyBlue, MAT.GLOSSY);
  // Seat platform
  mesh.box(x - 1.0, y + 2.75, z - 1.0, x + 1.0, y + 3.0, z + 1.0, PAL.white, MAT.GLOSSY);
  mesh.box(x - 0.75, y + 3.0, z - 0.75, x + 0.75, y + 3.75, z + 0.75, PAL.redLife, MAT.GLOSSY);
  // Canopy shade
  for (const sx of [-0.75, 0.75]) {
    mesh.box(x + sx - 0.125, y + 3.0, z - 0.75, x + sx + 0.125, y + 5.25, z - 0.5, PAL.white, MAT.METAL);
    mesh.box(x + sx - 0.125, y + 3.0, z + 0.5, x + sx + 0.125, y + 5.25, z + 0.75, PAL.white, MAT.METAL);
  }
  mesh.box(x - 1.25, y + 5.25, z - 1.25, x + 1.25, y + 5.5, z + 1.25, PAL.redLife, MAT.FABRIC);
  mesh.box(x - 1.0, y + 5.5, z - 1.0, x + 1.0, y + 5.75, z + 1.0, PAL.white, MAT.FABRIC);
  // Access ladder steps
  for (let i = 0; i < 6; i++) {
    mesh.box(x - 0.5, y + 0.4 + i * 0.4, z - faceZ * 0.875 - 0.125, x + 0.5, y + 0.6 + i * 0.4, z - faceZ * 0.875 + 0.125, PAL.lemon, MAT.METAL, { step: MINI });
  }
  // Red rescue buoy
  mesh.box(x + 1.0, y + 2.5, z - 0.25, x + 1.25, y + 3.0, z + 0.25, PAL.redLife, MAT.GLOSSY, { step: MINI });
}

export function addBuntingString(mesh, p0, p1, sag = 1.2, count = 9) {
  const colors = [PAL.skyBlue, PAL.lemon, PAL.pink, PAL.mint, PAL.white];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = p0[0] + (p1[0] - p0[0]) * t;
    const z = p0[2] + (p1[2] - p0[2]) * t;
    const y = p0[1] + (p1[1] - p0[1]) * t - Math.sin(t * Math.PI) * sag;
    // Rope segment
    mesh.miniBox(x - 0.06, y, z - 0.06, x + 0.06, y + 0.125, z + 0.06, PAL.white, MAT.FABRIC);
    if (i > 0 && i < count) {
      const c = colors[i % colors.length];
      mesh.miniBox(x - 0.25, y - 0.375, z - 0.06, x + 0.25, y, z + 0.06, c, MAT.FABRIC);
      mesh.miniBox(x - 0.125, y - 0.625, z - 0.06, x + 0.125, y - 0.375, z + 0.06, c, MAT.FABRIC);
    }
  }
}

export function buildEnvironment(mesh, rng) {
  // === 1. Ocean seabed extending far beyond the park on North (-Z) and East (+X) ===
  mesh.box(-620, -6.0, -620, 620, -4.0, 620, PAL.poolFloorDeep, MAT.MATTE, { mask: 4, ao: 1.0 });
  // Shallow sunlit sand shelf along North & East coast
  mesh.box(-260, -2.5, -240, 260, -0.75, 160, PAL.sandWet, MAT.MATTE, { mask: 4 });
  mesh.box(-195, -0.75, -150, 200, -0.25, 130, PAL.sand, MAT.MATTE, { mask: 4 });

  // === 2. Park island embankment & main deck tiers ===
  // Base island retaining block rising out of the bay (top at -0.5 so pools/river are 100% uncovered!)
  mesh.box(-178, -2.0, -128, 178, -0.5, 128, PAL.sandWarm, MAT.MATTE, { mask: 63 ^ 8 });
  // Coastal sandy rim / riprap rock seawall facing bay (North & East)
  for (let x = -176; x < 176; x += 4) {
    const r = mulberry32((x + 500) * 13);
    const rw = 2 + Math.floor(r() * 3);
    const rh = 0.75 + r() * 1.25;
    mesh.box(x, -0.5, -128 - rw * 0.6, x + 4, rh, -124, r() > 0.4 ? PAL.rockMid : PAL.rockLight, MAT.ROCK, { wet: 0.45 });
  }
  for (let z = -126; z < 126; z += 4) {
    const r = mulberry32((z + 900) * 17);
    const rw = 2 + Math.floor(r() * 3);
    const rh = 0.75 + r() * 1.25;
    mesh.box(174, -0.5, z, 178 + rw * 0.6, rh, z + 4, r() > 0.4 ? PAL.rockMid : PAL.rockLight, MAT.ROCK, { wet: 0.45 });
  }

  // Main Mid-Row base park grass / walkway ground (Y=2.0) — cutouts around pools & slide splash zone!
  mesh.box(-170, -0.5, -120, 170, 2.0, -48, PAL.grassMid, MAT.MATTE);     // North base under mountain
  mesh.box(-170, -0.5, -48, 170, 1.0, -29, PAL.grassDark, MAT.MATTE);     // Lower sub-base under splash pools (water sits at 1.95!)
  mesh.box(-170, -0.5, -48, -122, 2.0, -29, PAL.grassMid, MAT.MATTE);     // West outer flank beside splash pools
  mesh.box(122, -0.5, -48, 170, 2.0, -29, PAL.grassMid, MAT.MATTE);       // East outer flank beside splash pools
  mesh.box(-170, -0.5, -29, -131, 2.0, 120, PAL.grassLight, MAT.MATTE);   // West greenbelt
  mesh.box(131, -0.5, -29, 170, 2.0, 120, PAL.grassLight, MAT.MATTE);     // East greenbelt
  mesh.box(-170, -0.5, 58, 170, 2.0, 120, PAL.grassMid, MAT.MATTE);       // South under front row

  // Front Row slightly elevated platform (Y=3.0, Z: 59..118, X: -136..+150) — cut around Kids Splash Pool (-112..-68, 68..98)!
  mesh.box(-136, 2.0, 59, 150, 3.0, 68, PAL.plazaTile, MAT.TILE, { aoBottom: 0.85 });
  mesh.box(-136, 2.0, 98, 150, 3.0, 118, PAL.plazaTile, MAT.TILE, { aoBottom: 0.85 });
  mesh.box(-136, 2.0, 68, -112, 3.0, 98, PAL.plazaTile, MAT.TILE, { aoBottom: 0.85 });
  mesh.box(-68, 2.0, 68, 150, 3.0, 98, PAL.plazaTile, MAT.TILE, { aoBottom: 0.85 });
  // Crisp white coping lip along north edge overlooking lazy river
  mesh.box(-136, 2.75, 58.75, 150, 3.25, 59.5, PAL.white, MAT.TILE);

  // Outer perimeter road / promenade & wide lush greenbelts
  mesh.box(-142, 2.0, 58, 152, 2.25, 60, PAL.whiteSoft, MAT.TILE);

  // Rear North Promenade connecting towers at foot of mountain (Z: -34..-29, Y=2.0 -> 2.25)
  mesh.box(-128, 1.75, -35, 128, 2.25, -28.75, PAL.plazaTile, MAT.TILE);
  mesh.box(-128, 2.0, -29.0, 128, 2.5, -28.5, PAL.white, MAT.TILE);

  // === 3. South Tree-lined Entrance Boulevard (Z: 120..260) ===
  mesh.box(-26, -0.5, 120, 26, 2.75, 290, PAL.plazaLight, MAT.TILE);
  mesh.box(-18, 2.75, 120, 18, 3.0, 290, PAL.asphalt, MAT.MATTE);
  // Crisp dashed center lane & crosswalks
  for (let z = 126; z < 280; z += 10) {
    mesh.box(-0.5, 3.0, z, 0.5, 3.06, z + 5, PAL.asphaltMark, MAT.MATTE, { step: MINI, noSnap: true });
  }
  for (let x = -14; x <= 14; x += 4) {
    mesh.box(x - 1, 3.0, 118.5, x + 1, 3.07, 124, PAL.white, MAT.TILE, { step: MINI, noSnap: true });
  }
  // Broad grass lawns flanking avenue
  mesh.box(-260, -0.5, 120, -26, 2.5, 290, PAL.grassMid, MAT.MATTE);
  mesh.box(26, -0.5, 120, 220, 2.5, 290, PAL.grassMid, MAT.MATTE);
  // Boulevard palm rows
  for (let z = 132; z <= 240; z += 18) {
    addPalmTree(mesh, -22, 2.75, z, rng, 1.05, 0.3);
    addPalmTree(mesh, 22, 2.75, z, rng, 1.05, Math.PI - 0.3);
  }

  // === 4. Low white perimeter fence & lush coconut palm border (X: ±168, Z: -118..+118) ===
  const postCol = PAL.white;
  for (let x = -168; x <= 168; x += 4) {
    if (Math.abs(x) < 20) continue; // Gate opening on south
    mesh.box(x - 0.25, 3.0, 118, x + 0.25, 4.25, 118.5, postCol, MAT.GLOSSY);
    mesh.box(x, 3.5, 118.125, x + 4, 3.75, 118.375, postCol, MAT.GLOSSY, { step: MINI });
    mesh.box(x - 0.25, 2.0, -118.5, x + 0.25, 3.25, -118, postCol, MAT.GLOSSY);
    mesh.box(x, 2.5, -118.375, x + 4, 2.75, -118.125, postCol, MAT.GLOSSY, { step: MINI });
  }
  for (let z = -118; z <= 118; z += 4) {
    mesh.box(-168.5, 2.0, z - 0.25, -168, 3.25, z + 0.25, postCol, MAT.GLOSSY);
    mesh.box(-168.375, 2.5, z, -168.125, 2.75, z + 4, postCol, MAT.GLOSSY, { step: MINI });
    mesh.box(168, 2.0, z - 0.25, 168.5, 3.25, z + 0.25, postCol, MAT.GLOSSY);
    mesh.box(168.125, 2.5, z, 168.375, 2.75, z + 4, postCol, MAT.GLOSSY, { step: MINI });
  }

  // Border coconut palms around park edges
  for (let x = -160; x <= 160; x += 14) {
    if (Math.abs(x) < 34) continue;
    addPalmTree(mesh, x + (rng() - 0.5) * 3, 2.0, -113 + (rng() - 0.5) * 2, rng, 0.9 + rng() * 0.3, -Math.PI * 0.5 + (rng() - 0.5));
    if (x >= 56 && x <= 130) continue; // Keep Dining Street shop roofs & ice cream cone completely unobstructed!
    addPalmTree(mesh, x + (rng() - 0.5) * 3, 2.5, 114.5 + (rng() - 0.5) * 1.5, rng, 0.9 + rng() * 0.25, Math.PI * 0.5 + (rng() - 0.5));
  }
  for (let z = -104; z <= 104; z += 14) {
    addPalmTree(mesh, -160 + (rng() - 0.5) * 4, 2.0, z, rng, 0.95 + rng() * 0.35, Math.PI + (rng() - 0.5));
    addPalmTree(mesh, 160 + (rng() - 0.5) * 4, 2.0, z, rng, 0.9 + rng() * 0.3, (rng() - 0.5));
  }

  // === 5. West Green Rolling Hills Ridge (X: -200..-430) ===
  const hillRng = mulberry32(7901);
  for (let gx = -410; gx <= -180; gx += 12) {
    for (let gz = -220; gz <= 260; gz += 12) {
      const dist = Math.abs(gx + 290) / 140;
      const n = fbm2(gx * 0.012, gz * 0.012, 3);
      const h = Math.max(0, (1 - dist * dist * 0.72) * (16 + n * 44) - (gz < -160 ? 20 : 0));
      if (h > 1.5) {
        const snapH = snap(h, 1.0);
        const col = snapH > 32 ? PAL.grassLight : snapH > 16 ? PAL.grassMid : PAL.grassDark;
        mesh.box(gx, -1.0, gz, gx + 12.25, snapH, gz + 12.25, col, MAT.MATTE, { aoTop: 1.0, aoBottom: 0.85 });
        if (hillRng() > 0.78 && snapH > 8) {
          addShrubCluster(mesh, gx + 6, snapH, gz + 6, hillRng, 2.5);
        }
      }
    }
  }

  // === 6. Distant Coastal City Skyline (NE Horizon: X: 140..480, Z: -460..-320) ===
  const cityRng = mulberry32(7988);
  for (let i = 0; i < 34; i++) {
    const bx = 60 + cityRng() * 440;
    const bz = -340 - cityRng() * 140;
    const bw = 12 + Math.floor(cityRng() * 20);
    const bd = 12 + Math.floor(cityRng() * 18);
    const bh = 28 + Math.floor(cityRng() * 92);
    const wall = i % 3 === 0 ? PAL.white : (i % 3 === 1 ? PAL.cityWallA : PAL.cityWallB);
    mesh.box(bx, -1.0, bz, bx + bw, bh, bz + bd, wall, MAT.MATTE, { aoTop: 1.0 });
    // Sky-blue roof cap & stepped spire
    mesh.box(bx + 1, bh, bz + 1, bx + bw - 1, bh + 3, bz + bd - 1, PAL.cityRoof, MAT.GLOSSY);
    if (cityRng() > 0.5) {
      mesh.box(bx + bw * 0.28, bh + 3, bz + bd * 0.28, bx + bw * 0.72, bh + 12, bz + bd * 0.72, PAL.white, MAT.MATTE);
    }
    // Crisp horizontal glass ribbon bands (clean silhouette from afar, zero moire)
    for (let fy = 12; fy < bh - 6; fy += 10) {
      mesh.box(bx - 0.25, fy, bz + 1.5, bx + bw + 0.25, fy + 2.5, bz + bd - 1.5, PAL.glassWindow, MAT.GLOSSY);
    }
  }
  // Distant low landmass under skyline
  mesh.box(30, -2.0, -520, 560, 2.0, -300, PAL.sandWarm, MAT.MATTE);
}

// Reusable dynamic boat builders (sailboats & cruise ship animated on bay)
export function buildSailboatMesh() {
  const m = { data: [] };
  // Use simple local boxes collected in an array then returned as VoxelMesh
  return m;
}
