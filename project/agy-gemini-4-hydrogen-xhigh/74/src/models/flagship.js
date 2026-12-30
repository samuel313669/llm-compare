// Sovereign-Class Flagship (1140 x 312 x 272 voxels) on universal VOXEL_SIZE = 1.0 grid
// Built with bifurcated terraced carapace & recessed spine channel motif.

import { VoxelGrid } from '../voxelMesher.js';
import { MAT } from './palette.js';

export function buildFlagship() {
  const g = new VoxelGrid();

  // 1. Main Armored Core Hull Sweep: z in [-560, +576]
  // 8-voxel bow/stern terrace steps & 16-voxel midbody give crisp sculptural silhouette (~145k tris)
  for (let z = -560; z < 568;) {
    const step = (z < -416 || z >= 256) ? 8 : 16;
    const zNext = Math.min(568, z + step);
    const zMid = z + step * 0.5;
    let halfW, yTop, yBot, trenchW = 0;

    if (zMid < -416) {
      const u = (zMid + 560) / 144;
      halfW = Math.round(74 + u * 64);
      yTop = Math.round(40 + u * 38);
      yBot = Math.round(-40 - u * 36);
    } else if (zMid < -160) {
      const mid = 1 - Math.abs(zMid + 288) / 128;
      halfW = Math.round(138 + mid * 18);
      yTop = Math.round(78 + Math.pow(mid, 0.7) * 66);
      yBot = Math.round(-76 - Math.pow(mid, 0.7) * 56);
    } else if (zMid < -20) {
      const u = (zMid + 160) / 140;
      halfW = Math.round(152 - u * 16);
      yTop = Math.round(76 - u * 22);
      yBot = Math.round(-74 + u * 20);
    } else if (zMid < 256) {
      const u = (zMid + 20) / 276;
      halfW = Math.round(136 - u * 32);
      yTop = Math.round(52 - u * 12);
      yBot = Math.round(-54 + u * 14);
    } else {
      const u = (zMid - 256) / 312;
      halfW = Math.round(104 - Math.pow(u, 1.15) * 44);
      yTop = Math.round(40 - u * 16);
      yBot = Math.round(-40 + u * 18);
      trenchW = Math.round(18 + u * 14);
    }

    if (trenchW === 0) {
      g.fillBox(-halfW, yBot + 8, z, halfW, yTop - 8, zNext, MAT.ARMOR_PRIMARY);
      g.fillBox(-halfW + 14, yBot, z, halfW - 14, yTop, zNext, MAT.ARMOR_ALT);
      g.fillSymBoxX(halfW - 4, yBot + 14, z, halfW, yBot + 18, zNext, MAT.DARK_FRAME);
      g.fillSymBoxX(halfW - 4, yTop - 18, z, halfW, yTop - 14, zNext, MAT.DARK_FRAME);
    } else {
      const outerW = halfW;
      const innerW = trenchW;
      if (outerW - innerW > 8) {
        g.fillSymBoxX(innerW, yBot + 6, z, outerW, yTop - 6, zNext, MAT.ARMOR_PRIMARY);
        g.fillSymBoxX(innerW + 6, yBot, z, outerW - 10, yTop, zNext, MAT.ARMOR_LIGHT);
        g.fillSymBoxX(innerW, yBot + 8, z, innerW + 3, yTop - 8, zNext, MAT.DARK_FRAME);
        if ((z % 16) === 0) {
          g.fillSymBoxX(innerW, 4, z + 1, innerW + 2, 7, zNext - 1, MAT.GLOW_CYAN);
          g.fillSymBoxX(innerW, 18, z + 2, innerW + 2, 20, zNext - 2, MAT.GLOW_BLUE);
        }
      }
    }
    z = zNext;
  }

  // 2. Sculpted Layered Exterior Armor Plates, Deep Trenches & Transverse Ribs
  const armorBands = [
    { z0: -480, z1: -416, hw: 112, yt: 58, yb: -56, mat: MAT.ARMOR_ALT },
    { z0: -400, z1: -288, hw: 162, yt: 84, yb: -78, mat: MAT.ARMOR_PRIMARY },
    { z0: -272, z1: -176, hw: 164, yt: 92, yb: -84, mat: MAT.ARMOR_LIGHT },
    { z0: -144, z1: -48,  hw: 158, yt: 68, yb: -66, mat: MAT.ARMOR_PRIMARY },
    { z0: -16,  z1: 112,  hw: 142, yt: 48, yb: -48, mat: MAT.ARMOR_ALT },
    { z0: 128,  z1: 240,  hw: 126, yt: 44, yb: -42, mat: MAT.ARMOR_PRIMARY },
    { z0: 272,  z1: 416,  hw: 108, yt: 36, yb: -34, mat: MAT.ARMOR_LIGHT, split: 24 },
    { z0: 432,  z1: 556,  hw: 86,  yt: 26, yb: -24, mat: MAT.ARMOR_PRIMARY, split: 30 },
  ];

  for (const b of armorBands) {
    const minX = b.split || 44;
    g.fillSymBoxX(minX, -10, b.z0, b.hw, 12, b.z1, b.mat);
    g.fillSymBoxX(minX + 10, 12, b.z0 + 8, b.hw - 12, 22, b.z1 - 8, MAT.ARMOR_ALT);
    g.fillSymBoxX(minX + 10, -22, b.z0 + 8, b.hw - 12, -10, b.z1 - 8, MAT.DARK_FRAME);

    g.fillSymBoxX(b.hw - 4, -6, b.z0 + 4, b.hw + 2, 8, b.z1 - 4, MAT.TRIM_METAL);
    for (let rz = b.z0 + 16; rz < b.z1 - 12; rz += 48) {
      g.fillSymBoxX(minX + 8, -14, rz, b.hw - 2, 16, rz + 6, MAT.TRIM_METAL);
      g.fillSymBoxX(b.hw - 3, -3, rz + 1, b.hw + 1, 5, rz + 5, MAT.GLOW_CYAN);
    }

    if (!b.split) {
      g.fillSymBoxX(28, b.yt - 6, b.z0 + 8, 76, b.yt + 6, b.z1 - 8, MAT.ARMOR_ALT);
      g.fillSymBoxX(36, b.yt + 4, b.z0 + 16, 64, b.yt + 11, b.z1 - 16, MAT.ARMOR_LIGHT);
      g.fillSymBoxX(22, b.yb - 8, b.z0 + 8, 66, b.yb + 4, b.z1 - 8, MAT.DARK_FRAME);
      for (let kz = b.z0 + 16; kz < b.z1 - 12; kz += 36) {
        g.fillSymBoxX(18, b.yb - 14, kz, 54, b.yb - 2, kz + 6, MAT.TRIM_METAL);
      }
    }
  }

  // Deep transverse hull trenches
  const trenchZs = [-412, -284, -168, -28, 120, 256];
  for (const tz of trenchZs) {
    g.carveBox(-168, -62, tz - 5, 168, 62, tz + 5);
    g.fillBox(-98, -42, tz - 4, 98, 42, tz + 4, MAT.DARK_FRAME);
    for (let bx = -84; bx <= 84; bx += 28) {
      g.fillBox(bx - 3, -46, tz - 5, bx + 3, 46, tz + 5, MAT.TRIM_METAL);
    }
    g.fillSymBoxX(58, -8, tz - 2, 102, 8, tz + 2, MAT.GLOW_BLUE);
    g.fillSymBoxX(66, -3, tz - 1, 96, 3, tz + 1, MAT.GLOW_CYAN);
  }

  // Ventral Spine Keel Blade
  for (let z = -464; z < 432; z += 16) {
    const keelDepth = z < -150 ? -136 : Math.round(-72 + ((z + 464) / 896) * 34);
    g.fillBox(-10, keelDepth, z, 10, keelDepth + 24, z + 16, MAT.DARK_FRAME);
    if ((z % 32) === 0) {
      g.fillBox(-13, keelDepth - 4, z + 2, 13, keelDepth + 16, z + 10, MAT.TRIM_METAL);
      g.fillBox(-5, keelDepth - 6, z + 4, 5, keelDepth - 2, z + 8, MAT.GLOW_BLUE);
    }
  }

  // 3. Dorsal Command Citadel Tower [-168, -24]
  g.fillBox(-74, 50, -168, 74, 122, -24, MAT.ARMOR_PRIMARY);
  g.fillBox(-84, 54, -152, 84, 86, -42, MAT.ARMOR_ALT);
  g.fillBox(-58, 118, -154, 58, 128, -38, MAT.ARMOR_LIGHT);
  g.fillBox(-40, 128, -138, 40, 136, -64, MAT.TRIM_METAL);
  g.fillBox(-14, 136, -124, 14, 146, -86, MAT.DARK_FRAME);
  g.fillSymBoxX(22, 136, -120, 26, 152, -114, MAT.TRIM_METAL);
  g.fillSymBoxX(23, 150, -119, 25, 156, -115, MAT.GLOW_CYAN);

  // Reactor Citadel Dorsal Spine Fin [-400, -170] + Stepped Aft Buttress Terraces [-472, -400]
  g.fillBox(-48, 92, -400, 48, 142, -170, MAT.ARMOR_ALT);
  g.fillBox(-24, 138, -380, 24, 150, -190, MAT.ARMOR_LIGHT);
  // Sculpted stepped buttress cascade sloping down from reactor tower to stern deck
  g.fillBox(-122, 68, -424, 122, 118, -396, MAT.ARMOR_PRIMARY);
  g.fillBox(-106, 58, -448, 106, 98, -420, MAT.ARMOR_ALT);
  g.fillBox(-86, 48, -472, 86, 78, -444, MAT.ARMOR_PRIMARY);
  g.fillSymBoxX(58, 72, -426, 98, 96, -422, MAT.DARK_FRAME);
  g.fillSymBoxX(64, 78, -427, 92, 90, -423, MAT.GLOW_CYAN);
  g.fillSymBoxX(44, 58, -450, 76, 76, -446, MAT.DARK_FRAME);
  g.fillSymBoxX(48, 62, -451, 70, 72, -447, MAT.GLOW_BLUE);
  for (let rz = -385; rz <= -195; rz += 24) {
    g.fillBox(-52, 102, rz, 52, 134, rz + 8, MAT.TRIM_METAL);
    g.fillSymBoxX(49, 108, rz + 2, 53, 124, rz + 6, MAT.GLOW_CYAN);
  }

  // 4. Sculpted Multi-Tiered Stern Thruster Assembly & Swept Shroud Fins [-584, -470]
  // Carve recessed dark stern engine bay cavity so nozzles nest inside overhanging armor cowls!
  g.carveBox(-62, -42, -572, 62, 42, -516);
  g.fillBox(-68, -46, -522, 68, 46, -504, MAT.DARK_FRAME);
  // Overhanging upper & lower terraced stern armor shrouds + swept lateral stabilizer fins
  g.fillBox(-64, 42, -576, 64, 54, -460, MAT.ARMOR_ALT);
  g.fillBox(-44, 52, -562, 44, 62, -470, MAT.ARMOR_LIGHT);
  g.fillBox(-64, -54, -576, 64, -42, -460, MAT.ARMOR_ALT);
  g.fillBox(-44, -62, -562, 44, -52, -470, MAT.DARK_FRAME);
  // Swept lateral tail fins & dorsal tail fin
  g.fillSymBoxX(76, -8, -568, 128, 8, -460, MAT.ARMOR_PRIMARY);
  g.fillSymBoxX(120, -14, -574, 130, 14, -472, MAT.TRIM_METAL);
  g.fillSymBoxX(126, -4, -568, 131, 4, -482, MAT.GLOW_CYAN);
  g.fillBox(-8, 54, -560, 8, 96, -440, MAT.ARMOR_ALT);
  g.fillBox(-4, 88, -552, 4, 102, -455, MAT.TRIM_METAL);

  const mainNozzles = [
    { cx: -32, cy: 20, rO: 20, rI: 12, z0: -576, z1: -508 },
    { cx: 32,  cy: 20, rO: 20, rI: 12, z0: -576, z1: -508 },
    { cx: -32, cy: -20, rO: 20, rI: 12, z0: -576, z1: -508 },
    { cx: 32,  cy: -20, rO: 20, rI: 12, z0: -576, z1: -508 },
    { cx: -78, cy: 0,  rO: 19, rI: 11, z0: -560, z1: -492 },
    { cx: 78,  cy: 0,  rO: 19, rI: 11, z0: -560, z1: -492 },
  ];
  const drawSteppedNozzleZ = (cx, cy, z0, z1, rO, rI, matOuter, matInner) => {
    const mid = Math.round(rO * 0.72);
    g.fillBox(cx - rO, cy - mid, z0, cx + rO, cy + mid, z1, matOuter);
    g.fillBox(cx - mid, cy - rO, z0, cx + mid, cy + rO, z1, matOuter);
    const lip = Math.round(rI * 0.72);
    g.carveBox(cx - rI, cy - lip, z0 - 2, cx + rI, cy + lip, z1 - 8);
    g.carveBox(cx - lip, cy - rI, z0 - 2, cx + lip, cy + rI, z1 - 8);
    g.fillBox(cx - rI + 2, cy - lip + 2, z0 + 18, cx + rI - 2, cy + lip - 2, z1 - 4, matInner);
    g.fillBox(cx - lip + 2, cy - rI + 2, z0 + 18, cx + lip - 2, cy + rI - 2, z1 - 4, matInner);
    g.fillBox(cx - rI + 5, cy - rI + 5, z0 + 26, cx + rI - 5, cy + rI - 5, z1 - 8, MAT.GLOW_WHITE);
  };
  for (const n of mainNozzles) {
    drawSteppedNozzleZ(n.cx, n.cy, n.z0 + 14, n.z1, n.rO + 3, n.rI + 1, MAT.ARMOR_ALT, MAT.DARK_VENT);
    drawSteppedNozzleZ(n.cx, n.cy, n.z0, n.z0 + 24, n.rO, n.rI, MAT.TRIM_METAL, MAT.GLOW_CYAN);
  }
  const auxNozzles = [
    { cx: -112, cy: 14, rO: 11, rI: 6, z0: -524, z1: -474 },
    { cx: 112,  cy: 14, rO: 11, rI: 6, z0: -524, z1: -474 },
    { cx: -112, cy: -14, rO: 11, rI: 6, z0: -524, z1: -474 },
    { cx: 112,  cy: -14, rO: 11, rI: 6, z0: -524, z1: -474 },
  ];
  for (const n of auxNozzles) {
    drawSteppedNozzleZ(n.cx, n.cy, n.z0, n.z1, n.rO, n.rI, MAT.TRIM_METAL, MAT.GLOW_CYAN);
  }

  // 5. Spinal Main Beam Cannon Physical Structure
  g.fillBox(-24, 18, 175, 24, 52, 290, MAT.DARK_FRAME);
  g.fillSymBoxX(18, 22, 185, 28, 48, 285, MAT.ARMOR_LIGHT);
  g.fillSymBoxX(10, 24, 290, 21, 46, 540, MAT.TRIM_METAL);
  g.fillSymBoxX(14, 28, 300, 24, 42, 528, MAT.ARMOR_PRIMARY);
  for (let cz = 310; cz <= 510; cz += 36) {
    g.fillSymBoxX(12, 20, cz, 29, 28, cz + 8, MAT.DARK_FRAME);
    g.fillBox(-14, 44, cz + 2, 14, 50, cz + 8, MAT.TRIM_METAL);
  }
  g.fillBox(-6, 31, 290, 6, 39, 512, MAT.DARK_VENT);
  g.fillBox(-3, 33, 294, 3, 37, 506, MAT.GLOW_BLUE);

  // 6. Pulse Turret Mounting Pedestals
  const hullTurretMounts = [
    [-64, 46, 170], [64, 46, 170],
    [-82, 52, 40],  [82, 52, 40],
    [-98, 78, -220],[98, 78, -220],
    [-82, -56, 80], [82, -56, 80],
  ];
  for (const [tx, ty, tz] of hullTurretMounts) {
    const dir = ty >= 0 ? 1 : -1;
    g.fillBox(tx - 12, ty - 6 * dir, tz - 14, tx + 12, ty + 4 * dir, tz + 14, MAT.DARK_FRAME);
    g.fillBox(tx - 9, ty + 2 * dir, tz - 10, tx + 9, ty + 7 * dir, tz + 10, MAT.TRIM_METAL);
  }

  // 7. CARVE CLEAN UNOBSTRUCTED INTERIOR CAVITIES & EXTERIOR APERTURES
  // A) Power Core Atrium
  g.fillBox(-130, -130, -414, 130, 130, -156, MAT.DARK_FRAME);
  g.carveBox(-126, -126, -410, 126, 126, -160);

  // B) Through-Hangar: flush recessed flank launch bay (no protruding external frame)
  g.carveBox(54, -28, -160, 168, 36, 220);
  g.carveBox(136, -22, -30, 175, 28, 190);
  // Flush armored hangar brow & bevel sill embedded within flank thickness
  g.fillBox(136, 27, -34, 152, 34, 194, MAT.ARMOR_ALT);
  g.fillBox(136, -29, -34, 152, -22, 194, MAT.ARMOR_ALT);
  g.fillBox(140, -22, -34, 152, 27, -26, MAT.TRIM_METAL);
  g.fillBox(140, -22, 188, 152, 27, 196, MAT.TRIM_METAL);
  g.fillBox(148, -21, -24, 151, -19, 186, MAT.GLOW_CYAN);
  g.fillBox(148, 25, -24, 151, 27, 186, MAT.GLOW_AMBER);
  g.carveBox(66, -16, 200, 126, 22, 248);

  // Connecting Portal between Hangar rear (z = -160) & Power Core Atrium
  g.carveBox(68, -24, -168, 122, 26, -152);
  g.fillBox(64, 24, -166, 126, 30, -154, MAT.TRIM_METAL);
  g.fillBox(64, -28, -166, 126, -22, -154, MAT.TRIM_METAL);

  // C) Command Bridge: x in [-65, 65], y in [54, 114], z in [-160, -30]
  g.carveBox(-65, 54, -160, 65, 114, -30);
  // Wide Panoramic Forward Viewport facing bow & fleet (z in [-36, -20], x in [-54, 54], y in [64, 96])
  g.carveBox(-54, 64, -38, 54, 96, -16);
  // Viewport framing mullions (thin vertical posts far to edges so central view is super clear!)
  g.fillSymBoxX(50, 64, -32, 55, 96, -26, MAT.TRIM_METAL);
  g.fillBox(-55, 95, -34, 55, 100, -24, MAT.TRIM_METAL);
  g.fillBox(-55, 60, -34, 55, 65, -24, MAT.TRIM_METAL);
  // Open elevator/galley shaft connecting Power Core Atrium (z=-160, y=54..90) into Bridge aft
  g.carveBox(-32, 46, -172, 32, 92, -146);

  // D) Energy Loading & Conduit Corridor: x in [-52, 52], y in [-26, 46], z in [-30, 310]
  g.carveBox(-52, -26, -30, 52, 46, 310);
  // Open vertical/diagonal access drop from Bridge forward floor (z=-30, y=54) into Corridor aft (z=-18, y=10)
  g.carveBox(-24, 6, -42, 24, 68, -4);
  // Open forward Breech Portal exiting Corridor (z=310) straight out between bow mandibles (y in [-18, +20])
  g.carveBox(-26, -18, 298, 26, 20, 345);
  // Ensure bow central canyon stays 100% clear below Spinal Cannon (y < 20, x in [-22, 22])
  g.carveBox(-22, -22, 305, 22, 21, 575);

  const mesh = g.buildMesh({ includeTranslucent: false });

  // Build animated Spinal Cannon Accelerator Ring Coils (12 individual segments along z)
  const coilGrid = new VoxelGrid();
  coilGrid.fillBox(-10, -8, -3, 10, 8, 3, MAT.TRIM_METAL);
  coilGrid.carveBox(-6, -4, -3, 6, 4, 3);
  coilGrid.fillBox(-5, -3, -2, 5, 3, 2, MAT.GLOW_CYAN);
  const coilMesh = coilGrid.buildMesh({ includeTranslucent: false });

  // Build Pulse Turret Head Model (rotatable turret + twin voxel barrels)
  const turretGrid = new VoxelGrid();
  turretGrid.fillBox(-8, 0, -9, 8, 7, 9, MAT.ARMOR_PRIMARY);
  turretGrid.fillBox(-6, 7, -7, 6, 10, 6, MAT.ARMOR_LIGHT);
  turretGrid.fillBox(-9, 1, -6, 9, 6, 4, MAT.DARK_FRAME);
  // Twin extended gun barrels along +Z
  turretGrid.fillSymBoxX(3, 3, 8, 6, 6, 24, MAT.TRIM_METAL);
  turretGrid.fillSymBoxX(4, 4, 10, 5, 5, 25, MAT.GLOW_CYAN);
  // Detached hovering thruster base skirt for pylon drones
  turretGrid.fillBox(-7, -3, -7, 7, 0, 7, MAT.DARK_FRAME);
  turretGrid.fillBox(-4, -4, -4, 4, -2, 4, MAT.GLOW_BLUE);
  const turretMesh = turretGrid.buildMesh({ includeTranslucent: false });

  return {
    hullMesh: mesh,
    coilMesh,
    turretMesh,
    hullTurretMounts,
    // 4 detached floating pylon turret offsets around Flagship
    pylonTurretOffsets: [
      [-148, 38, 120],
      [148, 38, 120],
      [-164, 52, -70],
      [164, 52, -70],
    ],
    // 12 Spinal Cannon coil positions along Z
    coilPositions: Array.from({ length: 12 }, (_, i) => [0, 35, 305 + i * 17]),
  };
}
