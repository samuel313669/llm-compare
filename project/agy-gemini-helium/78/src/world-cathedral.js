// Upper Citadel Terrace, Grand Stairs, Ceremonial Plaza, Byzantine-Gothic Cathedral,
// Main & 4 Side Domes, Rose Window, Twin Bell Towers, Flying Buttresses, Spire,
// Floating Crystal Orb + 3 Interlocking Golden Chain-Link Rings, Rear Reservoir

import { MeshBuilder } from './mesh.js';
import { WORLD } from './config.js';
import { MAT, TAU, lerp } from './math.js';

export function buildCathedral() {
  const mb = new MeshBuilder();
  const whiteStone = [0.94, 0.91, 0.85];
  const ivory = [0.96, 0.93, 0.87];
  const cream = [0.89, 0.82, 0.70];
  const copper = [0.33, 0.62, 0.57];
  const copperDark = [0.24, 0.48, 0.44];
  const gold = [0.94, 0.78, 0.36];
  const bronze = [0.76, 0.58, 0.28];
  const woodDark = [0.36, 0.25, 0.17];
  const flagAzure = [0.22, 0.45, 0.74];

  const baseY = WORLD.mainIsland.citadelY; // 15.8

  // 1. Monumental Upper Citadel Platform (y=6.4..15.8)
  mb.boxBase(0, 6.2, -3.5, 29.0, baseY - 6.2, 31.0, whiteStone, MAT.STONE, { aoBot: 0.68, aoTop: 1.0 });
  // Chamfered buttresses wrapping upper citadel retaining wall
  for (const sx of [-14.8, 14.8]) {
    for (let z = -15; z <= 8; z += 5.75) {
      mb.boxBase(sx, 6.2, z, 2.0, baseY - 6.0, 1.5, cream, MAT.STONE);
    }
  }
  // Molding cornice along terrace edge
  mb.boxBase(0, baseY - 0.5, -3.5, 30.2, 0.7, 32.2, cream, MAT.STONE);
  // Terrace perimeter balustrade (leaving front Grand Stairs opening & rear Reservoir clear!)
  for (const sx of [-14.2, 14.2]) {
    mb.boxBase(sx, baseY + 0.2, -3.5, 0.65, 1.05, 30.0, ivory, MAT.STONE);
    for (let z = -17.5; z <= 10.5; z += 4.6) {
      mb.boxBase(sx, baseY + 0.2, z, 1.05, 1.35, 1.05, whiteStone, MAT.STONE);
    }
  }
  for (const sx of [-9.4, 9.4]) {
    mb.boxBase(sx, baseY + 0.2, 11.4, 9.6, 1.05, 0.65, ivory, MAT.STONE);
  }

  // 2. Grand Ceremonial Stairs rising from y=6.4 (z=24.0) to y=15.8 (z=11.4) with 2 landings!
  const s1Start = [0, 6.4, 24.4];
  const s1End = [0, 9.6, 20.4];
  const s2Start = [0, 9.6, 18.4];
  const s2End = [0, 12.8, 14.6];
  const s3Start = [0, 12.8, 13.0];
  const s3End = [0, baseY, 10.4];

  mb.stairs(s1Start, s1End, 8.6, 7, ivory, MAT.STONE, { fillUnder: true, parapet: 0.7, parapetH: 1.15 });
  mb.boxBase(0, 6.2, 19.4, 10.2, 3.4, 2.4, whiteStone, MAT.STONE); // Landing 1
  mb.stairs(s2Start, s2End, 8.2, 7, ivory, MAT.STONE, { fillUnder: true, parapet: 0.68, parapetH: 1.15 });
  mb.boxBase(0, 6.2, 13.8, 9.8, 6.6, 2.0, whiteStone, MAT.STONE); // Landing 2
  mb.stairs(s3Start, s3End, 8.0, 7, ivory, MAT.STONE, { fillUnder: true, parapet: 0.65, parapetH: 1.15 });

  // Lamp posts flanking Grand Stairs landings
  for (const sx of [-4.6, 4.6]) {
    mb.lampPost(sx, 6.4, 24.4, 2.9);
    mb.lampPost(sx, 9.6, 19.4, 2.9);
    mb.lampPost(sx, 12.8, 13.8, 2.9);
    mb.lampPost(sx, baseY + 0.1, 10.5, 3.1);
  }

  // 3. Ceremonial Radial Star Plaza (in front of cathedral portal at (0, 15.8, 7.6))
  mb.boxBase(0, baseY + 0.02, 7.6, 17.5, 0.14, 7.8, [1, 1, 1], MAT.PLAZA, { uvScale: 0.1 });
  // Circular star medallion inlay right on the plaza floor!
  mb.frustum(0, baseY + 0.04, 7.6, 4.8, 4.8, 0.16, 28, [1, 1, 1], MAT.PLAZA, { uvU: 1, uvV: 1 });
  // Two rows of varied classical statues on tall pedestals flanking Ceremonial Plaza
  for (let i = 0; i < 3; i++) {
    const z = 10.6 - i * 2.8;
    mb.statue(-6.8, baseY + 0.12, z, 0.88, Math.PI * 0.5, { col: ivory, pedestalH: 1.9, pose: i });
    mb.statue(6.8, baseY + 0.12, z, 0.88, -Math.PI * 0.5, { col: ivory, pedestalH: 1.9, pose: i + 1 });
  }

  // 4. Byzantine-Gothic Cathedral Main Massing (centered at (0, 15.8, -2.5))
  const cZ = -2.5;
  // Plinth / stylobate
  mb.boxBase(0, baseY, cZ, 21.8, 1.35, 19.2, cream, MAT.STONE);
  // Cruciform main nave + broad transepts
  mb.boxBase(0, baseY + 1.35, cZ, 13.6, 12.6, 18.2, ivory, MAT.STONE, { aoBot: 0.72, aoTop: 1.0 });
  mb.boxBase(0, baseY + 1.35, cZ, 20.6, 10.8, 10.6, whiteStone, MAT.STONE, { aoBot: 0.74, aoTop: 1.0 });
  // Warm clerestory stained/glowing side windows along transepts & nave
  for (const sx of [-10.35, 10.35]) {
    for (const wz of [-2.4, 0, 2.4]) {
      mb.box(sx, baseY + 7.2, cZ + wz, 0.25, 4.2, 1.3, [1.0, 0.82, 0.46], MAT.WARM_GLOW);
    }
  }
  // Nave & transept copper-green roofs with golden ridge beams
  mb.gableRoof(0, baseY + 13.95, cZ, 13.8, 18.4, 3.2, copper, MAT.COPPER, { ry: Math.PI * 0.5, overhang: 0.5, wallCol: ivory, wallMat: MAT.STONE });
  mb.gableRoof(0, baseY + 12.15, cZ, 20.8, 10.8, 2.9, copper, MAT.COPPER, { overhang: 0.45, wallCol: whiteStone, wallMat: MAT.STONE });
  mb.boxBase(0, baseY + 17.0, cZ, 0.42, 0.36, 18.2, gold, MAT.GOLD);
  mb.boxBase(0, baseY + 14.95, cZ, 20.6, 0.32, 0.4, gold, MAT.GOLD);

  // Rear apse semi-cylindrical sanctuary behind nave
  mb.frustum(0, baseY + 1.35, cZ - 9.0, 5.6, 5.5, 10.2, 18, ivory, MAT.STONE);
  mb.sphere(0, baseY + 11.55, cZ - 9.0, 5.75, 4.2, 5.75, 18, 9, copper, MAT.COPPER, { thetaStart: 0, thetaEnd: Math.PI * 0.5, ribCount: 8, ribAmp: 0.03 });
  mb.sphere(0, baseY + 15.85, cZ - 9.0, 0.35, 0.45, 0.35, 8, 6, gold, MAT.GOLD);

  // 5. Grand Central Ribbed Byzantine Dome + Windowed Drum (§6.2)
  const drumBase = baseY + 13.6;
  mb.boxBase(0, drumBase - 0.6, cZ, 12.6, 1.4, 12.6, cream, MAT.STONE);
  mb.frustum(0, drumBase + 0.6, cZ, 6.2, 6.0, 5.8, 24, ivory, MAT.STONE, { uvU: 6, uvV: 1.5, aoBot: 0.8 });
  // Drum cornice + colonnette pilasters & glowing lancet windows around full 360°!
  mb.frustum(0, drumBase + 6.4, cZ, 6.05, 6.65, 0.85, 24, cream, MAT.STONE);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const wx = Math.sin(a) * 6.06, wz = cZ + Math.cos(a) * 6.06;
    mb.box(wx, drumBase + 3.4, wz, 1.05, 3.0, 0.28, [1.0, 0.84, 0.50], MAT.WARM_GLOW, { ry: a });
    const pa = a + Math.PI / 12;
    mb.frustum(Math.sin(pa) * 6.28, drumBase + 0.6, cZ + Math.cos(pa) * 6.28, 0.34, 0.30, 5.8, 8, whiteStone, MAT.STONE);
  }
  // Main verdigris copper dome shell
  const domeCenterY = drumBase + 7.1; // 36.5
  const domeR = 6.35;
  const domeH = 7.4;
  mb.sphere(0, domeCenterY, cZ, domeR, domeH, domeR, 28, 14, copper, MAT.COPPER, {
    thetaStart: 0, thetaEnd: Math.PI * 0.5, ribCount: 12, ribAmp: 0.025, uvScaleU: 6, uvScaleV: 3,
  });
  // 12 gleaming gilded gold ribs sweeping up the grand dome!
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const ribPts = [];
    for (let s = 0; s <= 10; s++) {
      const th = lerp(Math.PI * 0.49, 0.16, s / 10);
      const r = Math.sin(th) * (domeR + 0.16);
      const y = domeCenterY + Math.cos(th) * (domeH + 0.1);
      ribPts.push([Math.sin(a) * r, y, cZ + Math.cos(a) * r]);
    }
    mb.tube(ribPts, 0.16, 6, gold, MAT.GOLD, { ao: 1.0 });
  }
  // Golden collar ring at base & crown of grand dome
  mb.torus(0, domeCenterY + 0.25, cZ, domeR + 0.12, 0.22, 28, 7, gold, MAT.GOLD);
  mb.torus(0, domeCenterY + domeH - 0.1, cZ, 1.55, 0.2, 20, 7, gold, MAT.GOLD);

  // 6. Four Satellite Side Domes clustered around the Main Dome (§6.2)
  const subDomes = [
    [-5.8, -5.2], [5.8, -5.2], [-5.8, 5.2], [5.8, 5.2],
  ];
  for (const [dx, dz] of subDomes) {
    const sx = dx, sz = cZ + dz;
    const sy = baseY + 11.4;
    mb.frustum(sx, sy, sz, 2.75, 2.65, 3.8, 16, ivory, MAT.STONE);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      mb.box(sx + Math.sin(a) * 2.66, sy + 1.9, sz + Math.cos(a) * 2.66, 0.55, 1.65, 0.18, [1.0, 0.84, 0.52], MAT.WARM_GLOW, { ry: a });
    }
    mb.frustum(sx, sy + 3.8, sz, 2.7, 3.05, 0.45, 16, cream, MAT.STONE);
    mb.sphere(sx, sy + 4.2, sz, 2.95, 3.2, 2.95, 18, 9, copperDark, MAT.COPPER, {
      thetaStart: 0, thetaEnd: Math.PI * 0.5, ribCount: 8, ribAmp: 0.03,
    });
    // Tiny gilded ribs & lantern cupola atop each side dome
    mb.torus(sx, sy + 4.25, sz, 2.98, 0.11, 18, 5, gold, MAT.GOLD);
    mb.frustum(sx, sy + 7.2, sz, 0.72, 0.65, 1.25, 10, ivory, MAT.STONE);
    mb.sphere(sx, sy + 8.45, sz, 0.78, 0.88, 0.78, 10, 6, copper, MAT.COPPER, { thetaStart: 0, thetaEnd: Math.PI * 0.5 });
    mb.frustum(sx, sy + 9.25, sz, 0.08, 0.04, 1.25, 6, gold, MAT.GOLD);
  }

  // 7. Gothic Front Portal (+Z face), REAL open recessed pointed arch, half-open doors & forward Rose Window!
  const portZ = cZ + 9.1; // +6.6
  // Split portico into left pier, right pier, and upper spandrel wall above arch so doorway is genuinely OPEN!
  mb.boxBase(-3.95, baseY + 1.35, portZ + 0.95, 2.75, 13.0, 2.25, ivory, MAT.STONE);
  mb.boxBase(3.95, baseY + 1.35, portZ + 0.95, 2.75, 13.0, 2.25, ivory, MAT.STONE);
  mb.boxBase(0, baseY + 7.2, portZ + 0.95, 5.4, 7.15, 2.25, ivory, MAT.STONE);
  // Decorative Gothic blind pilasters & cornice banding across portico facade
  for (const px of [-4.9, -2.95, 2.95, 4.9]) {
    mb.boxBase(px, baseY + 1.35, portZ + 2.08, 0.42, 12.8, 0.34, cream, MAT.STONE);
  }
  mb.boxBase(0, baseY + 8.3, portZ + 2.1, 10.9, 0.45, 0.42, cream, MAT.STONE);
  mb.gableRoof(0, baseY + 14.35, portZ + 0.95, 11.2, 2.6, 3.2, cream, MAT.STONE, { overhang: 0.35, wallCol: ivory, wallMat: MAT.STONE });
  mb.frustum(0, baseY + 17.55, portZ + 2.1, 0.08, 0.04, 1.45, 6, gold, MAT.GOLD);
  mb.box(0, baseY + 18.5, portZ + 2.1, 0.72, 0.14, 0.12, gold, MAT.GOLD);
  // Warm golden glowing sanctuary interior visible straight through the open recessed doorway!
  mb.boxBase(0, baseY + 1.35, portZ + 0.05, 5.1, 5.9, 0.35, [1.0, 0.76, 0.34], MAT.WARM_GLOW);
  mb.boxBase(0, baseY + 1.35, portZ + 0.95, 5.1, 0.25, 2.25, [0.82, 0.74, 0.58], MAT.STONE);
  // 3 nested concentric recessed Gothic pointed arches framing doorway
  mb.arch(0, baseY + 4.4, portZ + 1.98, 2.58, 0.62, 0.92, 16, ivory, MAT.STONE, { pointed: true, voussoirs: true });
  mb.arch(0, baseY + 4.5, portZ + 1.42, 2.22, 0.46, 0.85, 16, cream, MAT.STONE, { pointed: true, voussoirs: true });
  mb.arch(0, baseY + 4.6, portZ + 0.92, 1.88, 0.36, 0.75, 16, gold, MAT.GOLD, { pointed: true, voussoirs: false });
  // Half-open monumental oak & bronze cathedral doors protruding cleanly inside the recessed portal
  mb.boxBase(-1.82, baseY + 1.35, portZ + 1.05, 1.75, 5.2, 0.28, woodDark, MAT.WOOD, { ry: -0.95 });
  mb.boxBase(1.82, baseY + 1.35, portZ + 1.05, 1.75, 5.2, 0.28, woodDark, MAT.WOOD, { ry: 0.88 });
  // Portico guardian statues flanking doorway
  mb.statue(-3.85, baseY + 1.35, portZ + 2.3, 0.98, 0, { col: ivory, pedestalH: 1.4, pose: 2 });
  mb.statue(3.85, baseY + 1.35, portZ + 2.3, 0.98, 0, { col: ivory, pedestalH: 1.4, pose: 1 });
  // HUGE luminous Gothic Rose Window projected clearly forward of the spandrel wall!
  const roseY = baseY + 11.4;
  mb.torus(0, roseY, portZ + 2.22, 2.42, 0.30, 24, 8, ivory, MAT.STONE, { rx: Math.PI * 0.5 });
  mb.torus(0, roseY, portZ + 2.32, 2.12, 0.14, 24, 6, gold, MAT.GOLD, { rx: Math.PI * 0.5 });
  const rwBase = mb.vertexCount;
  mb.pushVert(0, roseY, portZ + 2.24, 0, 0, 1, 0.5, 0.5, [1, 1, 1], 1.0, MAT.STAINED);
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * TAU;
    mb.pushVert(Math.cos(a) * 2.12, roseY + Math.sin(a) * 2.12, portZ + 2.24, 0, 0, 1, 0.5 + Math.cos(a) * 0.48, 0.5 + Math.sin(a) * 0.48, [1, 1, 1], 1.0, MAT.STAINED);
  }
  for (let i = 0; i < 24; i++) mb.pushTri(rwBase, rwBase + 1 + i, rwBase + 2 + i);

  // 8. Twin Front Bell Towers flanking facade (§6.2)
  for (const sgn of [-1, 1]) {
    const bx = sgn * 7.6;
    const bz = portZ + 0.1;
    // Tier 1
    mb.boxBase(bx, baseY + 1.35, bz, 4.4, 11.5, 4.4, ivory, MAT.STONE);
    mb.boxBase(bx, baseY + 12.85, bz, 4.85, 0.5, 4.85, cream, MAT.STONE);
    // Tier 2 (slightly recessed)
    mb.boxBase(bx, baseY + 13.35, bz, 3.85, 6.2, 3.85, whiteStone, MAT.STONE);
    mb.box(bx, baseY + 16.4, bz + 1.98, 1.0, 2.4, 0.2, [1.0, 0.85, 0.52], MAT.WARM_GLOW);
    mb.boxBase(bx, baseY + 19.55, bz, 4.25, 0.45, 4.25, cream, MAT.STONE);
    // Tier 3 open belfry with corner piers & visible hanging bronze bell
    for (const cx of [-1.45, 1.45]) {
      for (const cz2 of [-1.45, 1.45]) {
        mb.boxBase(bx + cx, baseY + 20.0, bz + cz2, 0.55, 4.0, 0.55, ivory, MAT.STONE);
      }
    }
    mb.frustum(bx, baseY + 20.9, bz, 0.82, 0.3, 1.25, 12, bronze, MAT.BRONZE);
    mb.boxBase(bx, baseY + 24.0, bz, 4.2, 0.55, 4.2, cream, MAT.STONE);
    // Spire + gilded finial + tiny flag
    mb.frustum(bx, baseY + 24.55, bz, 2.55, 0.12, 7.6, 8, copper, MAT.COPPER, { phase: Math.PI / 8 });
    mb.sphere(bx, baseY + 32.3, bz, 0.28, 0.34, 0.28, 8, 6, gold, MAT.GOLD);
    mb.flag(bx, baseY + 32.4, bz, 2.6, 2.1, 0.9, flagAzure, 0.32 + sgn * 0.1);
  }

  // 9. Flying Buttresses & Gothic Pinnacles along nave sides (§6.2)
  for (const sgn of [-1, 1]) {
    for (const bzOff of [-6.8, -3.4, 0.0, 3.4]) {
      const bz = cZ + bzOff;
      const pierX = sgn * 10.6;
      const wallX = sgn * 6.8;
      // Outer buttress pier
      mb.boxBase(pierX, baseY + 1.35, bz, 1.45, 10.8, 1.45, whiteStone, MAT.STONE);
      // Gothic pinnacle spire atop each buttress pier
      mb.frustum(pierX, baseY + 12.15, bz, 0.92, 0.08, 4.2, 4, cream, MAT.STONE, { phase: Math.PI * 0.25 });
      mb.sphere(pierX, baseY + 16.45, bz, 0.18, 0.22, 0.18, 6, 4, gold, MAT.GOLD);
      // Upper flying arch strut springing inward toward nave clerestory
      const fPts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        fPts.push([lerp(pierX, wallX, t), baseY + 8.8 + Math.sin(t * Math.PI * 0.5) * 4.2, bz]);
      }
      mb.tube(fPts, 0.34, 6, ivory, MAT.STONE, { ao: 0.94 });
      // Lower secondary flyer
      const lPts = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        lPts.push([lerp(pierX, wallX, t), baseY + 5.8 + Math.sin(t * Math.PI * 0.5) * 3.1, bz]);
      }
      mb.tube(lPts, 0.26, 5, cream, MAT.STONE, { ao: 0.9 });
    }
  }

  // 10. Slender Multi-tier Cathedral Spire above Main Dome (§6.2)
  const spireBase = domeCenterY + domeH - 0.1; // 43.8
  mb.frustum(0, spireBase, cZ, 1.95, 1.72, 3.8, 12, ivory, MAT.STONE);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    mb.box(Math.sin(a) * 1.76, spireBase + 1.9, cZ + Math.cos(a) * 1.76, 0.48, 2.0, 0.16, [1.0, 0.86, 0.54], MAT.WARM_GLOW, { ry: a });
  }
  mb.frustum(0, spireBase + 3.8, cZ, 1.92, 2.15, 0.45, 12, gold, MAT.GOLD);
  mb.frustum(0, spireBase + 4.25, cZ, 1.68, 1.25, 3.6, 12, copper, MAT.COPPER);
  mb.frustum(0, spireBase + 7.85, cZ, 1.32, 0.72, 3.4, 10, ivory, MAT.STONE);
  mb.frustum(0, spireBase + 11.25, cZ, 0.85, 0.22, 1.8, 10, gold, MAT.GOLD);
  // Cradle prongs reaching up beneath the floating Crystal Orb
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI * 0.25;
    mb.tube([
      [Math.sin(a) * 0.75, spireBase + 11.4, cZ + Math.cos(a) * 0.75],
      [Math.sin(a) * 1.65, spireBase + 12.6, cZ + Math.cos(a) * 1.65],
      [Math.sin(a) * 1.92, spireBase + 13.8, cZ + Math.cos(a) * 1.92],
    ], 0.11, 5, gold, MAT.GOLD);
  }

  // 11. Rear Stone Reservoir receiving water directly from Waterwheel Island aqueduct (§7)
  const resZ = -21.0;
  mb.boxBase(0, baseY - 0.5, resZ, 13.8, 3.6, 8.8, whiteStone, MAT.STONE);
  // Raised carved reservoir basin walls holding water at y=18.6
  mb.boxBase(0, baseY + 3.1, resZ - 4.1, 13.8, 0.9, 0.85, cream, MAT.STONE);
  mb.boxBase(-6.5, baseY + 3.1, resZ, 0.85, 0.9, 8.8, cream, MAT.STONE);
  mb.boxBase(6.5, baseY + 3.1, resZ, 0.85, 0.9, 8.8, cream, MAT.STONE);
  mb.boxBase(0, baseY + 3.1, resZ + 4.1, 13.8, 0.9, 0.85, cream, MAT.STONE);
  // Sluice spouts pouring out East/West sides into terraced cascade pools!
  for (const sgn of [-1, 1]) {
    mb.boxBase(sgn * 7.4, baseY + 2.1, resZ, 1.8, 0.65, 2.6, ivory, MAT.STONE);
    // Cascade terrace basin step 1 (y=12.4)
    mb.boxBase(sgn * 11.8, 10.6, resZ + 1.4, 5.2, 1.8, 4.4, cream, MAT.STONE);
    mb.boxBase(sgn * 11.8, 12.4, resZ + 3.3, 5.2, 0.55, 0.55, whiteStone, MAT.STONE);
    // Cascade terrace basin step 2 (y=6.4)
    mb.boxBase(sgn * 16.5, 4.8, resZ + 4.0, 5.0, 1.8, 4.4, cream, MAT.STONE);
  }

  // 12. Dynamic Floating Crystal Orb + 3 Interlocking Golden Chain-Link Rings!
  const orbCenter = WORLD.mainIsland.orbCenter; // [0, 58.2, -2.5]
  const orbMB = new MeshBuilder();
  orbMB.sphere(0, 0, 0, 2.15, 2.15, 2.15, 22, 16, [0.68, 0.94, 1.0], MAT.ORB, { aoBot: 1.0, aoTop: 1.0 });

  const rings = [];
  const ringSpecs = [
    { majorR: 3.15, links: 18, tiltX: 0.48, tiltZ: 0.36, speedY: 0.42, speedX: 0.14 },
    { majorR: 3.95, links: 22, tiltX: -0.62, tiltZ: 0.52, speedY: -0.32, speedX: 0.18 },
    { majorR: 4.72, links: 26, tiltX: 1.12, tiltZ: -0.44, speedY: 0.22, speedX: -0.11 },
  ];
  for (const rs of ringSpecs) {
    const rMB = new MeshBuilder();
    for (let i = 0; i < rs.links; i++) {
      const a = (i / rs.links) * TAU;
      const lx = Math.cos(a) * rs.majorR;
      const lz = Math.sin(a) * rs.majorR;
      const alt = (i % 2 === 0) ? 0.0 : Math.PI * 0.5;
      // Actual interlocking forged gold chain links!
      rMB.torus(lx, 0, lz, 0.38, 0.095, 10, 5, gold, MAT.GOLD, {
        rx: alt,
        ry: -a,
        sx: 0.72,
        sy: 1.0,
        sz: 1.26,
      });
    }
    rings.push({
      built: rMB.build(),
      center: orbCenter,
      tiltX: rs.tiltX,
      tiltZ: rs.tiltZ,
      speedY: rs.speedY,
      speedX: rs.speedX,
    });
  }

  return {
    staticMesh: mb.build(),
    orbMesh: orbMB.build(),
    orbCenter,
    orbRings: rings,
  };
}
