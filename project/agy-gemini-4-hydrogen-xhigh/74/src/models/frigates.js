// Guard Frigate (204x96x62), Vanguard Frigate (228x118x48), CIWS Turret, Missile (16x4x4), Small Craft (28x18x9)
// All built on the universal VOXEL_SIZE = 1.0 grid with shared fleet architectural DNA.

import { VoxelGrid } from '../voxelMesher.js';
import { MAT } from './palette.js';

export function buildGuardFrigate() {
  const g = new VoxelGrid();
  // Compact armored wedge-brawler: z in [-102, +102] (204 long), x in [-48, +48] (96 wide), y in [-30, +32] (62 tall)
  for (let z = -102; z < 102; z += 8) {
    const zNext = Math.min(102, z + 8);
    const zMid = z + 4;
    let hw, yt, yb, gap = 0;

    if (zMid < -68) {
      const u = (zMid + 102) / 34;
      hw = Math.round(24 + u * 16);
      yt = Math.round(16 + u * 8);
      yb = Math.round(-16 - u * 8);
    } else if (zMid < 24) {
      const mid = 1 - Math.abs(zMid + 22) / 46;
      hw = Math.round(40 + mid * 8);
      yt = Math.round(24 + mid * 8);
      yb = Math.round(-24 - mid * 6);
    } else {
      const u = (zMid - 24) / 78;
      hw = Math.round(42 - u * 20);
      yt = Math.round(22 - u * 10);
      yb = Math.round(-22 + u * 10);
      gap = Math.round(5 + u * 4);
    }

    if (gap === 0) {
      g.fillBox(-hw, yb + 3, z, hw, yt - 3, zNext, MAT.ARMOR_PRIMARY);
      g.fillBox(-hw + 6, yb, z, hw - 6, yt, zNext, MAT.ARMOR_ALT);
      g.fillSymBoxX(hw - 2, -2, z, hw, 2, zNext, MAT.DARK_FRAME);
    } else if (hw - gap > 4) {
      g.fillSymBoxX(gap, yb + 2, z, hw, yt - 2, zNext, MAT.ARMOR_PRIMARY);
      g.fillSymBoxX(gap + 3, yb, z, hw - 4, yt, zNext, MAT.ARMOR_LIGHT);
      g.fillSymBoxX(gap, -3, z + 1, gap + 2, 3, zNext - 1, MAT.GLOW_CYAN);
    }
  }

  g.fillSymBoxX(22, -6, -54, 48, 8, 22, MAT.ARMOR_ALT);
  g.fillSymBoxX(28, 6, -44, 44, 14, 12, MAT.ARMOR_LIGHT);
  g.fillSymBoxX(45, -4, -46, 49, 5, 14, MAT.TRIM_METAL);
  g.fillBox(-14, 24, -48, 14, 32, 18, MAT.ARMOR_LIGHT);
  g.fillBox(-8, 28, -36, 8, 36, 6, MAT.TRIM_METAL);

  for (const rz of [-66, -12, 36]) {
    g.fillBox(-34, -20, rz, 34, 20, rz + 4, MAT.DARK_FRAME);
    g.fillSymBoxX(26, -3, rz + 1, 36, 3, rz + 3, MAT.GLOW_BLUE);
  }
  g.fillBox(-6, -32, -70, 6, -16, 48, MAT.DARK_FRAME);

  const ciwsMounts = [
    [-26, 20, 32],
    [26, 20, 32],
    [-32, 18, -34],
    [32, 18, -34],
  ];
  for (const [mx, my, mz] of ciwsMounts) {
    g.fillBox(mx - 7, my - 4, mz - 7, mx + 7, my + 1, mz + 7, MAT.DARK_FRAME);
    g.fillBox(mx - 5, my + 1, mz - 5, mx + 5, my + 3, mz + 5, MAT.TRIM_METAL);
  }

  // Dual heavy octagonal-stepped stern nozzles [-104, -84]
  for (const sx of [-15, 15]) {
    g.fillBox(sx - 12, -8, -104, sx + 12, 8, -84, MAT.TRIM_METAL);
    g.fillBox(sx - 8, -12, -104, sx + 8, 12, -84, MAT.TRIM_METAL);
    g.carveBox(sx - 7, -5, -105, sx + 7, 5, -90);
    g.carveBox(sx - 5, -7, -105, sx + 5, 7, -90);
    g.fillBox(sx - 5, -5, -93, sx + 5, 5, -86, MAT.GLOW_CYAN);
    g.fillBox(sx - 2, -2, -91, sx + 2, 2, -88, MAT.GLOW_WHITE);
  }

  const hullMesh = g.buildMesh({ includeTranslucent: false });

  const cg = new VoxelGrid();
  cg.fillBox(-5, 0, -6, 5, 6, 5, MAT.ARMOR_PRIMARY);
  cg.fillBox(-4, 6, -5, 4, 8, 3, MAT.ARMOR_LIGHT);
  cg.fillBox(-6, 1, -4, 6, 5, 3, MAT.DARK_FRAME);
  for (const [bx, by] of [[-3, 4], [3, 4], [-3, 2], [3, 2]]) {
    cg.fillBox(bx - 1, by - 1, 5, bx + 1, by + 1, 16, MAT.TRIM_METAL);
    cg.fillBox(bx, by, 15, bx + 1, by + 1, 17, MAT.GLOW_AMBER);
  }
  const ciwsMesh = cg.buildMesh({ includeTranslucent: false });

  return { hullMesh, ciwsMesh, ciwsMounts };
}

export function buildVanguardFrigate() {
  const g = new VoxelGrid();
  // Sleek extended destroyer: z in [-114, +114] (228 long), x in [-59, +59] (118 wide), y in [-22, +26] (48 tall)
  for (let z = -114; z < 114; z += 8) {
    const zNext = Math.min(114, z + 8);
    const zMid = z + 4;
    let hw, yt, yb, gap = 0;

    if (zMid < -72) {
      const u = (zMid + 114) / 42;
      hw = Math.round(18 + u * 16);
      yt = Math.round(10 + u * 8);
      yb = Math.round(-10 - u * 6);
    } else if (zMid < 10) {
      const u = (zMid + 72) / 82;
      hw = Math.round(34 - u * 8);
      yt = Math.round(18 + Math.sin(u * Math.PI) * 6);
      yb = Math.round(-16 - Math.sin(u * Math.PI) * 4);
    } else {
      const u = (zMid - 10) / 104;
      hw = Math.round(28 - u * 13);
      yt = Math.round(14 - u * 7);
      yb = Math.round(-12 + u * 6);
      gap = Math.round(4 + u * 4);
    }

    if (gap === 0) {
      g.fillBox(-hw, yb + 2, z, hw, yt - 2, zNext, MAT.ARMOR_PRIMARY);
      g.fillBox(-hw + 4, yb, z, hw - 4, yt, zNext, MAT.ARMOR_ALT);
    } else if (hw - gap > 3) {
      g.fillSymBoxX(gap, yb + 1, z, hw, yt - 1, zNext, MAT.ARMOR_PRIMARY);
      g.fillSymBoxX(gap + 2, yb, z, hw - 2, yt, zNext, MAT.ARMOR_LIGHT);
      g.fillSymBoxX(gap, -1, z + 1, gap + 1, 2, zNext - 1, MAT.GLOW_CYAN);
    }
  }

  g.fillSymBoxX(22, -4, -44, 34, 6, -12, MAT.DARK_FRAME);
  g.fillSymBoxX(32, -8, -56, 59, 9, 26, MAT.ARMOR_ALT);
  g.fillSymBoxX(36, 6, -50, 56, 13, 20, MAT.ARMOR_PRIMARY);
  g.fillSymBoxX(56, -5, -52, 60, 7, 22, MAT.TRIM_METAL);

  const missileSlots = [];
  for (let row = 0; row < 3; row++) {
    const mz = -40 + row * 22;
    for (let col = 0; col < 2; col++) {
      const mx = 40 + col * 10;
      g.carveSymBoxX(mx - 3, 5, mz - 5, mx + 3, 14, mz + 5);
      g.fillSymBoxX(mx - 4, 4, mz - 6, mx + 4, 13, mz - 5, MAT.DARK_FRAME);
      g.fillSymBoxX(mx - 4, 4, mz + 5, mx + 4, 13, mz + 6, MAT.DARK_FRAME);
      g.fillSymBoxX(mx - 4, 12, mz - 4, mx - 3, 14, mz + 4, MAT.GLOW_AMBER);
      missileSlots.push([-mx, 10, mz], [mx, 10, mz]);
    }
  }

  g.fillBox(-10, 18, -56, 10, 26, -10, MAT.ARMOR_LIGHT);
  g.fillBox(-12, 20, -48, 12, 24, -36, MAT.GLOW_CYAN);
  g.fillBox(-6, -22, -64, 6, -12, 28, MAT.DARK_FRAME);

  for (const [tx, ty] of [[-13, 4], [13, 4], [-13, -5], [13, -5]]) {
    g.fillBox(tx - 6, ty - 4, -114, tx + 6, ty + 4, -96, MAT.TRIM_METAL);
    g.carveBox(tx - 4, ty - 2, -115, tx + 4, ty + 2, -100);
    g.fillBox(tx - 4, ty - 2, -105, tx + 4, ty + 2, -98, MAT.GLOW_CYAN);
  }

  return {
    hullMesh: g.buildMesh({ includeTranslucent: false }),
    missileSlots,
  };
}

export function buildMissile() {
  const g = new VoxelGrid();
  // 16 voxels long (z in [-8, +8]), 4x4 cross section
  g.fillBox(-1, -1, -7, 1, 1, 6, MAT.ARMOR_LIGHT);
  g.fillBox(-1, -1, 6, 1, 1, 8, MAT.GLOW_AMBER); // glowing seeker tip
  g.fillBox(-1, -1, 2, 1, 1, 4, MAT.DARK_FRAME); // collar
  // Bifurcated tail fins
  g.fillBox(-2, 0, -8, 2, 1, -5, MAT.TRIM_METAL);
  g.fillBox(0, -2, -8, 1, 2, -5, MAT.TRIM_METAL);
  g.fillBox(-1, -1, -8, 1, 1, -7, MAT.GLOW_AMBER); // thruster core
  return g.buildMesh({ includeTranslucent: false });
}

export function buildSmallCraft() {
  const g = new VoxelGrid();
  // 28 long (z in [-14, +14]), 18 wide (x in [-9, +9]), 9 tall (y in [-4, +5])
  // Miniaturized bifurcated prongs + stepped wings + twin thrusters
  g.fillBox(-4, -2, -12, 4, 3, 5, MAT.ARMOR_PRIMARY);
  g.fillBox(-3, 2, -8, 3, 5, 2, MAT.ARMOR_LIGHT);
  g.fillBox(-2, 3, 0, 2, 4, 5, MAT.DARK_FRAME); // canopy visor
  // Twin forward prongs
  g.fillSymBoxX(2, -1, 5, 4, 2, 14, MAT.ARMOR_LIGHT);
  g.fillSymBoxX(2, 0, 12, 3, 1, 14, MAT.GLOW_CYAN);
  // Swept winglets
  g.fillSymBoxX(4, -1, -10, 9, 1, 0, MAT.ARMOR_ALT);
  g.fillSymBoxX(7, -2, -11, 9, 2, -2, MAT.TRIM_METAL);
  // Twin micro thrusters
  g.fillSymBoxX(1, -1, -14, 3, 1, -11, MAT.TRIM_METAL);
  g.fillSymBoxX(1, -1, -14, 3, 1, -13, MAT.GLOW_CYAN);
  return g.buildMesh({ includeTranslucent: false });
}
