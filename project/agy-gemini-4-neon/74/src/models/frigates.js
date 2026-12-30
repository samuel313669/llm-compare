// Fleet Support Ships & Weapons — All built on the exact same 1.0-unit voxel grid:
//  1) Escort Frigate (近卫舰 — "Bastion-Cleft"): 192 voxels long (~1/5.8 Flagship)
//     Compact, thick-shouldered brawler with stubby interlocked wings & 4 CIWS mounts.
//  2) Vanguard Frigate (前卫舰 — "Lance-Cleft"): 216 voxels long (~1/5.2 Flagship)
//     Longer, sleeker, wide-winged split-lance silhouette with rows of recessed missile cells.
//  3) Fleet Shuttle (小艇 — "Dart-Cleft"): 28 voxels long (~1/40 Flagship)
//     Crisp miniature distillation of the twin-pronged ceramic-and-bronze fleet motif.
//  4) Escort CIWS Rapid-Fire Turret (速射近防炮): Twin extended voxel barrels on armored dome.
//  5) Vanguard Voxel Missile (前卫导弹): 14-voxel solid stepped warhead + swept fins + nozzle.

import { VoxelBoxBuilder, SparseVoxelGrid } from '../voxel.js';
import { MAT, MAT_ID } from '../palette.js';

export const ESCORT_THRUSTERS = [
  { pos: [0, 0, -95],   radius: 10, length: 68, power: 1.0 },
  { pos: [24, -2, -89], radius: 7,  length: 52, power: 0.78 },
  { pos: [-24, -2, -89],radius: 7,  length: 52, power: 0.78 },
];

export const ESCORT_CIWS_MOUNTS = [
  { pos: [24, 17, 26] },
  { pos: [-24, 17, 26] },
  { pos: [30, 11, -24] },
  { pos: [-30, 11, -24] },
];

export const VANGUARD_THRUSTERS = [
  { pos: [28, 0, -106],  radius: 8, length: 64, power: 0.92 },
  { pos: [-28, 0, -106], radius: 8, length: 64, power: 0.92 },
  { pos: [0, -3, -102],  radius: 6, length: 48, power: 0.72 },
];

// Exact Vanguard wing missile bay launch cell coordinates (12 visible launch tubes!)
export const VANGUARD_MISSILE_CELLS = [
  [38, 12, 18], [46, 12, 10], [54, 12, 2],
  [38, 12, -8], [46, 12, -16],[54, 12, -24],
  [-38, 12, 18],[-46, 12, 10],[-54, 12, 2],
  [-38, 12, -8],[-46, 12, -16],[-54, 12, -24],
];

// ============================================================================
// 1. ESCORT FRIGATE (近卫舰 — 192 voxels long: Z -96..+96, W 94, H 56)
// ============================================================================
export function buildEscortFrigate() {
  const b = new VoxelBoxBuilder({ cellSize: 16, computeContactAO: true });

  // Heavy compact basalt inner hull
  b.box(-24, -18, -82, 24, 18, 66, MAT.FRAME_DARK, 0.80);

  // Compact twin-pronged blunt armored prow (Z: +46 .. +96)
  b.steppedTaperZ(44, 96, 8, (u) => ({
    x0: Math.round(8 - u * 2),
    y0: Math.round(-16 + u * 5),
    x1: Math.round(30 - u * 12),
    y1: Math.round(16 - u * 4),
    mat: u > 0.6 ? MAT.ARMOR_LIGHT : MAT.ARMOR_MAIN,
    aoBias: 0.94,
  }), MAT.ARMOR_MAIN, true);
  // Bronze prow tips & inner glowing cleft
  b.boxSymX(7, -8, 92, 17, 9, 97, MAT.TRIM_BRONZE, 0.98);
  b.box(-7, -8, 44, 7, 10, 86, MAT.FRAME_DEEP, 0.70);
  b.box(-3, -2, 48, 3, 4, 88, MAT.GLOW_CYAN, 1.0);
  // Heavy prow transverse bridge lock
  b.box(-22, 10, 62, 22, 17, 74, MAT.ARMOR_LIGHT, 0.96);
  b.box(-12, 16, 64, 12, 19, 72, MAT.TRIM_BRONZE, 0.98);

  // Thick interlocking shoulder armor & stubby heavy fortress wings (X: ±22..±47)
  b.boxSymX(14, 12, -58, 32, 22, 46, MAT.ARMOR_MAIN, 0.94);
  b.boxSymX(18, 20, -42, 28, 25, 34, MAT.ARMOR_LIGHT, 0.98);
  b.boxSymX(24, -14, -46, 42, 14, 34, MAT.ARMOR_MID, 0.90);
  // Stubby stepped armor flank shields
  b.boxSymX(38, -10, -34, 48, 10, 22, MAT.ARMOR_LIGHT, 0.94);
  b.boxSymX(45, -3, -26, 49, 3, 14, MAT.GLOW_CYAN_LO, 1.0);
  b.boxSymX(36, 9, -24, 44, 14, 16, MAT.TRIM_BRONZE, 0.96);

  // Compact dorsal fortress spine & bridge tower (Y: +16..+32)
  b.box(-14, 16, -54, 14, 28, 24, MAT.FRAME_RIB, 0.86);
  b.box(-16, 22, -32, 16, 31, 14, MAT.ARMOR_LIGHT, 0.96);
  b.box(-12, 25, 12, 12, 29, 16, MAT.GLOW_CYAN, 1.0); // Bridge slit
  b.boxSymX(6, 28, -46, 12, 34, -18, MAT.TRIM_BRONZE, 0.96);

  // Deep recessed hull trenches & cross-ribs
  for (const z of [-44, -8, 28]) {
    b.boxSymX(12, 10, z, 36, 18, z + 6, MAT.FRAME_DEEP, 0.72);
    b.boxSymX(16, 12, z + 2, 34, 15, z + 4, MAT.GLOW_CYAN_LO, 1.0);
  }

  // Thick armored ventral keel (Y: -26..-14)
  b.box(-20, -24, -64, 20, -14, 48, MAT.ARMOR_MID, 0.84);
  b.box(-10, -28, -44, 10, -22, 34, MAT.FRAME_RIB, 0.80);
  b.box(-6, -29, -30, 6, -26, 20, MAT.TRIM_DARK_BR, 0.88);

  // Protruding CIWS turret sponsons
  for (const m of ESCORT_CIWS_MOUNTS) {
    if (m.pos[0] > 0) {
      b.boxSymX(m.pos[0] - 6, m.pos[1] - 6, m.pos[2] - 7, m.pos[0] + 6, m.pos[1] - 1, m.pos[2] + 7, MAT.FRAME_RIB, 0.88);
      b.boxSymX(m.pos[0] - 5, m.pos[1] - 2, m.pos[2] - 5, m.pos[0] + 5, m.pos[1], m.pos[2] + 5, MAT.TRIM_BRONZE, 0.96);
    }
  }

  // Compact stern cowling & 3 recessed thruster nozzles
  b.box(-34, -16, -90, 34, 16, -68, MAT.ARMOR_MID, 0.88);
  for (const th of ESCORT_THRUSTERS) {
    const [cx, cy, cz] = th.pos;
    const r = th.radius;
    const d = Math.round(r * 1.6);
    b.steppedRing(cx, cy, cz, 'z', r + 1, r + 4, 2, d + 4, MAT.ARMOR_MAIN, { step: 2, radialSteps: 16 });
    b.steppedRing(cx, cy, cz, 'z', r - 1, r + 2, -2, 4, MAT.TRIM_BRONZE, { step: 2, radialSteps: 16 });
    b.steppedRing(cx, cy, cz, 'z', r - 3, r, 1, d, MAT.FRAME_DEEP, { step: 2, radialSteps: 16, aoBias: 0.65 });
    const cr = Math.max(3, Math.round(r * 0.65));
    b.box(cx - cr, cy - cr, cz + d - 4, cx + cr, cy + cr, cz + d + 2, MAT.ENGINE_CORE, 1.0);
  }

  return b.build();
}

// ============================================================================
// 2. VANGUARD FRIGATE (前卫舰 — 216 voxels long: Z -108..+108, W 124, H 42)
// ============================================================================
export function buildVanguardFrigate() {
  const b = new VoxelBoxBuilder({ cellSize: 16, computeContactAO: true });

  // Sleek long central fuselage spine
  b.box(-18, -12, -96, 18, 12, 54, MAT.FRAME_DARK, 0.82);
  b.box(-14, 10, -86, 14, 17, 46, MAT.ARMOR_MAIN, 0.94);
  b.box(-12, -16, -80, 12, -10, 44, MAT.ARMOR_MID, 0.86);

  // Elongated predatory twin-lance forward tines (Z: +28 .. +108 — huge contrast vs Escort!)
  b.steppedTaperZ(26, 108, 8, (u) => ({
    x0: Math.round(12 - u * 4),
    y0: Math.round(-10 + u * 4),
    x1: Math.round(28 - u * 13),
    y1: Math.round(12 - u * 5),
    mat: u > 0.5 ? MAT.ARMOR_LIGHT : MAT.ARMOR_MAIN,
    aoBias: 0.96,
  }), MAT.ARMOR_MAIN, true);
  // Glowing cyan energy spine running between the long twin tines
  b.boxSymX(8, -2, 32, 11, 3, 98, MAT.GLOW_CYAN, 1.0);
  b.boxSymX(9, -5, 102, 16, 6, 110, MAT.TRIM_BRONZE, 1.0);
  // Sleek cross-struts linking the twin lance prongs
  for (const bz of [48, 76]) {
    b.box(-12, 6, bz, 12, 11, bz + 6, MAT.FRAME_RIB, 0.88);
    b.box(-6, 9, bz + 1, 6, 12, bz + 5, MAT.TRIM_BRONZE, 0.96);
  }

  // Sleek low-profile dorsal command spine (Y: +15..+25)
  b.box(-10, 15, -52, 10, 23, 18, MAT.ARMOR_LIGHT, 0.96);
  b.box(-8, 18, 16, 8, 21, 20, MAT.GLOW_CYAN, 1.0);
  b.box(-3, 22, -46, 3, 26, 6, MAT.TRIM_BRONZE, 0.98);

  // Outstretched Wide Lateral Missile-Pod Wings (X: ±18 .. ±63, Z: -42 .. +32)
  // Step-swept silhouette with visible rows of recessed directional missile launch bays!
  b.boxSymX(16, -6, -34, 34, 8, 28, MAT.FRAME_RIB, 0.84);
  b.boxSymX(18, 6, -30, 32, 11, 24, MAT.ARMOR_MAIN, 0.94);

  // Outer wing-mounted missile launch racks (X: ±32 .. ±62, Z: -36 .. +28)
  b.boxSymX(32, -8, -36, 60, 10, 26, MAT.FRAME_DARK, 0.84);
  // Swept outer winglet ceramic blades extending to X = ±63
  b.boxSymX(56, -5, -44, 64, 9, 18, MAT.ARMOR_LIGHT, 0.96);
  b.boxSymX(58, -3, 16, 63, 6, 36, MAT.TRIM_BRONZE, 0.98);
  b.boxSymX(61, -1, -36, 65, 2, 12, MAT.GLOW_CYAN, 1.0);

  // Visible Stepped Rows of Recessed Missile Launch Cells & Seated Warhead Tips!
  for (const c of VANGUARD_MISSILE_CELLS) {
    if (c[0] > 0) {
      const x = c[0], y = c[1], z = c[2];
      // Individual stepped cell housing rim
      b.boxSymX(x - 4, y - 4, z - 5, x + 4, y + 1, z + 5, MAT.ARMOR_MID, 0.90);
      // Recessed dark cell interior
      b.boxSymX(x - 2, y - 2, z - 3, x + 2, y + 2, z + 3, MAT.FRAME_DEEP, 0.65);
      // Seated amber-tipped voxel missile cap peeking inside the launch tube!
      b.boxSymX(x - 1, y - 1, z - 2, x + 1, y + 2, z + 2, MAT.WEAPON_AMBER, 1.0);
    }
  }
  // Forward-facing armored missile rail cowl & amber accent stripe
  b.boxSymX(33, 8, 22, 58, 13, 28, MAT.ARMOR_LIGHT, 0.96);
  b.boxSymX(35, 9, 26, 56, 12, 29, MAT.TRIM_BRONZE, 0.98);

  // Twin Wide Sleek Aft Engine Nacelles (X: ±28, Z: -108 .. -48)
  b.boxSymX(14, -7, -96, 38, 9, -42, MAT.ARMOR_MAIN, 0.92);
  b.boxSymX(22, 7, -100, 34, 13, -50, MAT.ARMOR_LIGHT, 0.96);
  b.boxSymX(34, -4, -98, 42, 6, -54, MAT.FRAME_RIB, 0.88);
  b.box(-14, -10, -100, 14, 10, -68, MAT.ARMOR_MID, 0.88);

  for (const th of VANGUARD_THRUSTERS) {
    const [cx, cy, cz] = th.pos;
    const r = th.radius;
    const d = Math.round(r * 1.7);
    b.steppedRing(cx, cy, cz, 'z', r + 1, r + 4, 2, d + 4, MAT.ARMOR_MID, { step: 2, radialSteps: 16 });
    b.steppedRing(cx, cy, cz, 'z', r - 1, r + 2, -2, 4, MAT.TRIM_BRONZE, { step: 2, radialSteps: 16 });
    b.steppedRing(cx, cy, cz, 'z', r - 3, r, 1, d, MAT.FRAME_DEEP, { step: 2, radialSteps: 16, aoBias: 0.65 });
    const cr = Math.max(2, Math.round(r * 0.65));
    b.box(cx - cr, cy - cr, cz + d - 4, cx + cr, cy + cr, cz + d + 2, MAT.ENGINE_CORE, 1.0);
  }

  return b.build();
}

// ============================================================================
// 3. FLEET SHUTTLE (舰载小艇 — 28 voxels long: Z -14..+14, W 16, H 9)
// Exact 1/40th of Flagship length, built in SparseVoxelGrid with 4-corner AO!
// ============================================================================
export function buildShuttle() {
  const g = new SparseVoxelGrid(20, 12, 30, -10, -5, -14);

  // Main sleek ceramic body
  g.fillBox(-3, -2, -10, 3, 2, 7, MAT_ID.ARMOR_MAIN);
  g.fillBox(-2, 2, -8, 2, 4, 5, MAT_ID.ARMOR_LIGHT);
  // Miniature twin-pronged split nose (Z: +6..+14 — unmistakable fleet kin!)
  g.fillBoxSymX(1, -1, 7, 3, 2, 13, MAT_ID.ARMOR_LIGHT);
  g.fillBoxSymX(1, 0, 12, 3, 1, 14, MAT_ID.TRIM_BRONZE);
  // Recessed dark abstract sensor visor (no cockpit humans!)
  g.fillBox(-2, 1, 4, 2, 3, 8, MAT_ID.FRAME_DEEP);
  g.fillBox(-1, 1, 7, 1, 2, 9, MAT_ID.GLOW_CYAN);

  // Swept stubby wings with bronze tips & amber navigation markers
  g.fillBoxSymX(3, -1, -8, 6, 1, 2, MAT_ID.ARMOR_MID);
  g.fillBoxSymX(5, -2, -9, 8, 1, -1, MAT_ID.ARMOR_LIGHT);
  g.fillBoxSymX(7, -1, -8, 8, 0, -2, MAT_ID.TRIM_BRONZE);
  g.fillBoxSymX(6, 1, -7, 7, 2, -5, MAT_ID.GLOW_AMBER);

  // Dorsal fin keel
  g.fillBox(-1, 3, -10, 1, 5, -3, MAT_ID.FRAME_RIB);

  // Twin rear recessed engine nacelles + glowing cyan cores
  g.fillBoxSymX(1, -2, -13, 4, 1, -9, MAT_ID.FRAME_DARK);
  g.fillBoxSymX(2, -1, -14, 3, 0, -12, MAT_ID.ENGINE_CORE);
  g.fillBox(-1, -1, -13, 1, 1, -10, MAT_ID.TRIM_DARK_BR);

  return g.buildMesh(-1);
}

// ============================================================================
// 4. ESCORT CIWS RAPID-FIRE TURRET (速射近防炮 — 12 x 10 x 18 voxels)
// ============================================================================
export function buildCIWSTurret() {
  const g = new SparseVoxelGrid(14, 12, 22, -7, -2, -6);

  // Compact rotating armored drum housing
  g.fillBox(-4, 0, -4, 4, 5, 4, MAT_ID.ARMOR_MAIN);
  g.fillBox(-3, 5, -3, 3, 7, 3, MAT_ID.ARMOR_LIGHT);
  g.fillBox(-5, 1, -2, 5, 4, 2, MAT_ID.TRIM_BRONZE);
  g.fillBox(-1, 5, 2, 1, 7, 5, MAT_ID.GLOW_CYAN); // Targeting sensor slit

  // Twin long rapid-fire voxel barrels extending forward (Z: +4..+15)
  g.fillBoxSymX(2, 2, 3, 4, 4, 13, MAT_ID.FRAME_RIB);
  g.fillBoxSymX(2, 2, 12, 4, 4, 15, MAT_ID.TRIM_STEEL);
  g.fillBoxSymX(2, 3, 14, 3, 4, 16, MAT_ID.WEAPON_AMBER);

  return g.buildMesh(-1);
}

// ============================================================================
// 5. VANGUARD VOXEL MISSILE (前卫导弹 — 14 voxels long solid voxel ordnance)
// ============================================================================
export function buildVoxelMissile() {
  const g = new SparseVoxelGrid(8, 8, 16, -4, -4, -7);

  // Elongated ceramic-white missile fuselage
  g.fillBox(-1, -1, -6, 1, 1, 5, MAT_ID.ARMOR_LIGHT);
  // Amber/rust high-yield warhead nose cone
  g.fillBox(-1, -1, 5, 1, 1, 8, MAT_ID.ACCENT_RUST);
  g.fillBox(0, 0, 7, 1, 1, 9, MAT_ID.TRIM_BRONZE);
  // Cruciform rear stabilizer voxel fins
  g.fillBox(-3, -1, -6, 3, 1, -2, MAT_ID.FRAME_RIB);
  g.fillBox(-1, -3, -6, 1, 3, -2, MAT_ID.FRAME_RIB);
  // Blazing rocket motor nozzle voxel
  g.fillBox(-1, -1, -7, 1, 1, -5, MAT_ID.GLOW_AMBER_HI);

  return g.buildMesh(-1);
}
