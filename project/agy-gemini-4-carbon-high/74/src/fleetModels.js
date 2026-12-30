// All shared-motif 1x1x1 voxel starship, shuttle, weapon, missile, and shield envelope builders
// Design Motif: "Interlocking Stepped Tuning-Fork & Cavernous Laminar Shells" (嵌阶双叉与环腔层壳)

import { MAT, VoxelGrid, SteppedVoxelBuilder } from './voxelBuilder.js';
import { clamp, mix } from './math.js';

export const EMIT_GROUP = {
  AMBIENT: 0,
  BEAM_SEG_1: 1,
  BEAM_SEG_2: 2,
  BEAM_SEG_3: 3,
  BEAM_SEG_4: 4,
  BEAM_SEG_5: 5,
  BEAM_SEG_6: 6,
  THRUSTER: 7,
  MUZZLE: 8,
  PULSE_FLOW: 9,
};

// ---------------------------------------------------------------------------
// 1. Carrier Shuttle (舰载小艇: 28 voxels long, Z: -14..+14, X: -7..+7, Y: -4..+4)
//    1/40th scale distillation of the fleet dual-prong motif
// ---------------------------------------------------------------------------
export function buildShuttleModel() {
  const g = new VoxelGrid(16, 10, 30, -8, -5, -15);

  // Central fuselage body (Z: -12..+6)
  g.fillBox(-4, -2, -12, 4, 2, 6, MAT.HULL_LIGHT);
  g.fillBox(-5, -1, -10, 5, 1, 4, MAT.DARK_STRUCT);
  // Stepped lateral winglets (Z: -9..+3)
  g.symFillBoxX(4, -1, -9, 7, 1, 2, MAT.HULL_MID);
  g.symFillBoxX(6, 0, -7, 8, 1, -1, MAT.HULL_LIGHT);
  g.symFillBoxX(7, 0, -6, 8, 1, -4, MAT.BRONZE_TRIM);

  // Twin forward prongs (Z: +4..+14) with open central slot
  g.symFillBoxX(2, -1, 4, 5, 1, 10, MAT.HULL_LIGHT);
  g.symFillBoxX(2, -1, 10, 4, 1, 14, MAT.HULL_MID);
  g.symFillBoxX(2, 0, 12, 3, 1, 14, MAT.BRONZE_TRIM);
  // Central recessed sensor glow inside fork
  g.fillBox(-1, -1, 5, 1, 0, 7, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);

  // Translucent voxel cockpit canopy (Z: -2..+6, Y: +2..+4)
  g.fillBox(-3, 2, -4, 3, 3, 5, MAT.HULL_MID);
  g.fillBox(-2, 2, -1, 2, 4, 5, MAT.GLASS_CYAN);
  g.fillBox(-1, 2, 0, 1, 3, 3, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);

  // Dorsal spine & stern thruster cowling
  g.fillBox(-2, 2, -12, 2, 3, -3, MAT.HULL_LIGHT);
  g.symFillBoxX(1, -2, -14, 4, 2, -11, MAT.DARK_MECH);
  // Twin glowing stern nozzles
  g.symFillBoxX(2, -1, -14, 3, 1, -13, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.THRUSTER);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
    thrusters: [
      { pos: [-2.5, 0, -14.2], radius: 1.4, length: 16 },
      { pos: [2.5, 0, -14.2], radius: 1.4, length: 16 },
    ],
  };
}

// ---------------------------------------------------------------------------
// 2. Physical Voxel Missile (前卫体素导弹: 15 voxels long, Z: -7..+8)
// ---------------------------------------------------------------------------
export function buildMissileModel() {
  const g = new VoxelGrid(8, 8, 18, -4, -4, -8);

  // Body core
  g.fillBox(-1, -1, -6, 1, 1, 6, MAT.HULL_LIGHT);
  g.fillBox(-2, -1, -4, 2, 1, 3, MAT.HULL_LIGHT);
  g.fillBox(-1, -2, -4, 1, 2, 3, MAT.HULL_LIGHT);

  // Cruciform dark tail fins
  g.fillBox(-3, 0, -6, 3, 1, -2, MAT.DARK_MECH);
  g.fillBox(0, -3, -6, 1, 3, -2, MAT.DARK_MECH);

  // Bronze collar & glowing amber seeker tip
  g.fillBox(-1, -1, 3, 1, 1, 5, MAT.BRONZE_TRIM);
  g.fillBox(-1, -1, 5, 1, 1, 8, MAT.EMIT_AMBER, EMIT_GROUP.MUZZLE);

  // Stern thruster voxel
  g.fillBox(-1, -1, -7, 1, 1, -6, MAT.EMIT_AMBER, EMIT_GROUP.THRUSTER);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
  };
}

// ---------------------------------------------------------------------------
// 3. Flagship Pulse Turret (脉冲炮台: 30 voxels long x 20 wide x 16 tall)
//    Includes hover/barbette base, stepped armored housing, twin barrels & muzzles
// ---------------------------------------------------------------------------
export function buildPulseTurretModel() {
  const g = new VoxelGrid(24, 18, 34, -12, -6, -14);

  // Stepped pedestal / hover base (Y: -5..0, Z: -11..+8)
  g.fillBox(-8, -4, -9, 8, -1, 7, MAT.DARK_MECH);
  g.fillBox(-10, -3, -7, 10, 0, 5, MAT.HULL_MID);
  g.fillBox(-6, -5, -6, 6, -4, 4, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT); // hover pad glow
  g.symFillBoxX(8, -2, -6, 11, 1, 4, MAT.BRONZE_TRIM);

  // Turret armored upper cradle (Y: 0..+8, Z: -10..+7)
  g.fillBox(-9, 0, -10, 9, 6, 5, MAT.HULL_LIGHT);
  g.fillBox(-7, 6, -8, 7, 9, 3, MAT.HULL_LIGHT);
  g.fillBox(-5, 9, -6, 5, 10, 1, MAT.HULL_MID);
  // Central tuning-fork dark channel
  g.clearBox(-2, 2, -3, 2, 10, 6);
  g.fillBox(-2, 1, -4, 2, 3, 4, MAT.DARK_STRUCT);
  g.fillBox(-1, 3, -5, 1, 5, 3, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);

  // Twin stepped accelerator barrels (X: +-4.5, Z: +5..+19)
  g.symFillBoxX(3, 2, 5, 7, 6, 15, MAT.DARK_MECH);
  g.symFillBoxX(3, 5, 4, 7, 7, 12, MAT.HULL_LIGHT);
  g.symFillBoxX(3, 1, 10, 7, 2, 14, MAT.BRONZE_TRIM);
  g.symFillBoxX(4, 3, 15, 6, 5, 19, MAT.DARK_STRUCT);
  // Glowing emitter muzzles
  g.symFillBoxX(4, 3, 18, 6, 5, 20, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.MUZZLE);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
    muzzles: [
      [-5, 4, 20],
      [5, 4, 20],
    ],
  };
}

// ---------------------------------------------------------------------------
// 4. Close-Guard Rapid CIWS Turret (近卫速射近防炮: 16 voxels long x 12 wide)
// ---------------------------------------------------------------------------
export function buildCiwsTurretModel() {
  const g = new VoxelGrid(14, 12, 20, -7, -2, -8);

  // Armored barbette collar
  g.fillBox(-5, -2, -5, 5, 1, 5, MAT.BRONZE_TRIM);
  g.fillBox(-4, 1, -6, 4, 6, 3, MAT.HULL_LIGHT);
  g.fillBox(-3, 6, -5, 3, 8, 2, MAT.HULL_MID);
  g.clearBox(-1, 3, -2, 1, 8, 4);

  // Quad rapid-fire rotary barrels protruding from shell gap
  g.symFillBoxX(2, 2, 3, 4, 4, 11, MAT.DARK_MECH);
  g.symFillBoxX(2, 5, 3, 4, 7, 10, MAT.DARK_MECH);
  g.symFillBoxX(2, 2, 10, 4, 4, 12, MAT.EMIT_AMBER, EMIT_GROUP.MUZZLE);
  g.symFillBoxX(2, 5, 9, 4, 7, 11, MAT.EMIT_AMBER, EMIT_GROUP.MUZZLE);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
    muzzles: [
      [-3, 3.5, 12],
      [3, 3.5, 12],
    ],
  };
}

// ---------------------------------------------------------------------------
// 5. Close-Guard Escort Frigate (近卫舰: 184 voxels long, Z: -92..+92, W: 70, H: 44)
//    Compact, thick, muscular silhouette with stubby wings & 4 raised CIWS barbettes
// ---------------------------------------------------------------------------
export function buildCloseGuardModel() {
  const g = new VoxelGrid(76, 48, 188, -38, -24, -94);

  // Central heavy structural core (Z: -76..+54)
  g.fillBox(-14, -12, -74, 14, 12, 52, MAT.DARK_STRUCT);

  // Stepped primary armored carapace along Z (compact & thick!)
  for (let z = -72; z < 56; z += 4) {
    const t = (z + 72) / 128; // 0 aft -> 1 fwd
    const halfW = Math.round(16 + Math.sin(t * Math.PI) * 7);
    const topY = Math.round(13 + Math.sin(t * Math.PI * 0.9) * 5);
    const botY = -Math.round(11 + Math.sin(t * Math.PI) * 4);
    g.fillBox(-halfW, botY, z, halfW, topY, z + 4, MAT.HULL_LIGHT);
    // Dark recessed lateral trench
    g.symClearBoxX(halfW - 3, -3, z, halfW + 1, 3, z + 4);
    g.symFillBoxX(halfW - 4, -2, z, halfW - 2, 2, z + 4, MAT.DARK_STRUCT);
  }

  // Interlocking stubby heavy shoulder wings (短翼与叠层壳片咬合, Z: -44..+26)
  for (let step = 0; step < 6; step++) {
    const z0 = -42 + step * 5;
    const z1 = 26 - step * 4;
    const x0 = 15 + step * 3;
    const x1 = 22 + step * 3;
    const y0 = -8 + step;
    const y1 = 8 - Math.floor(step * 0.7);
    g.symFillBoxX(x0, y0, z0, x1, y1, z1, step % 2 === 0 ? MAT.HULL_LIGHT : MAT.HULL_MID);
  }
  // Wing dark recesses & cyan structural glow slots
  g.symFillBoxX(22, -2, -32, 34, 2, 14, MAT.DARK_MECH);
  g.symFillBoxX(33, -1, -24, 35, 1, 8, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);
  g.symFillBoxX(26, 7, -28, 31, 10, 8, MAT.BRONZE_TRIM);

  // Blunt muscular dual-prong bow (Z: +46..+92)
  for (let i = 0; i < 12; i++) {
    const z0 = 44 + i * 4;
    const z1 = z0 + 4;
    const outerX = Math.round(21 - i * 0.85);
    const innerX = Math.round(4 + i * 0.25);
    const yTop = Math.round(13 - i * 0.55);
    const yBot = -Math.round(11 - i * 0.5);
    // Upper & lower interlocked prongs
    g.symFillBoxX(innerX, -yBot > 2 ? yBot : -3, z0, outerX, yTop, z1, i > 8 ? MAT.HULL_MID : MAT.HULL_LIGHT);
    // Deep horizontal split groove in each prong
    g.symClearBoxX(innerX + 2, -2, z0, outerX + 1, 2, z1);
    g.symFillBoxX(innerX + 1, -1, z0, innerX + 3, 1, z1, MAT.DARK_STRUCT);
  }
  // Central bow cavity energy core & bridge slit
  g.clearBox(-5, -8, 46, 5, 10, 93);
  g.fillBox(-4, -3, 38, 4, 3, 52, MAT.DARK_MECH);
  g.fillBox(-3, -2, 50, 3, 2, 55, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);
  // Compact armored bridge citadel (Z: -12..+24, Y: +16..+22)
  g.fillBox(-10, 15, -14, 10, 21, 22, MAT.HULL_MID);
  g.fillBox(-7, 17, -8, 7, 23, 16, MAT.HULL_LIGHT);
  g.fillBox(-5, 19, 15, 5, 21, 18, MAT.GLASS_CYAN);

  // Ventral stepped keel ribs
  for (let z = -60; z <= 36; z += 16) {
    g.fillBox(-9, -18, z, 9, -13, z + 9, MAT.HULL_MID);
    g.fillBox(-5, -19, z + 2, 5, -15, z + 7, MAT.DARK_MECH);
  }

  // 4 Prominent protruding CIWS gun barbettes (突出的炮座)
  const ciwsMounts = [
    [-16, 15, 22],
    [16, 15, 22],
    [-24, 10, -18],
    [24, 10, -18],
  ];
  for (const [mx, my, mz] of ciwsMounts) {
    g.fillBox(mx - 6, my - 5, mz - 7, mx + 6, my, mz + 7, MAT.DARK_MECH);
    g.fillBox(mx - 5, my - 2, mz - 6, mx + 5, my + 1, mz + 6, MAT.BRONZE_TRIM);
  }

  // Tapered stern & twin stepped rectangular thruster chambers (Z: -92..-72)
  for (let i = 0; i < 5; i++) {
    const z0 = -74 - i * 4;
    const z1 = z0 + 4;
    const w = 22 - i * 2;
    const h = 14 - i;
    g.fillBox(-w, -h, z0, w, h, z1, i % 2 === 0 ? MAT.HULL_MID : MAT.DARK_MECH);
  }
  // Carve twin deep thruster chambers (X: +-10, Y: -7..+7, Z: -93..-80)
  g.symClearBoxX(4, -7, -94, 16, 7, -81);
  g.symFillBoxX(3, -8, -92, 17, 8, -89, MAT.BRONZE_TRIM);
  g.symClearBoxX(5, -6, -94, 15, 6, -82);
  g.symFillBoxX(5, -5, -84, 15, 5, -81, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.THRUSTER);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
    ciwsMounts,
    thrusters: [
      { pos: [-10, 0, -91], radius: 6.5, length: 58 },
      { pos: [10, 0, -91], radius: 6.5, length: 58 },
    ],
  };
}

// ---------------------------------------------------------------------------
// 6. Vanguard Escort Destroyer (前卫舰: 212 voxels long, Z: -106..+106, W: 92, H: 40)
//    Sleek elongated dual-prong bow + swept outrigger missile cell arrays
// ---------------------------------------------------------------------------
export function buildVanguardModel() {
  const g = new VoxelGrid(96, 44, 216, -48, -22, -108);

  // Slender elongated central spine (Z: -94..+46)
  g.fillBox(-10, -8, -94, 10, 9, 46, MAT.DARK_STRUCT);
  for (let z = -88; z < 44; z += 6) {
    const t = (z + 88) / 132;
    const hw = Math.round(12 + Math.sin(t * Math.PI) * 4);
    g.fillBox(-hw, -9, z, hw, 11, z + 5, MAT.HULL_LIGHT);
    g.fillBox(-hw + 3, 11, z + 1, hw - 3, 14, z + 5, MAT.HULL_MID);
  }

  // Long slender forward dual prongs (Z: +28..+106) — elongated silhouette contrast!
  for (let i = 0; i < 19; i++) {
    const z0 = 30 + i * 4;
    const z1 = z0 + 4;
    const xInner = Math.round(5 + i * 0.12);
    const xOuter = Math.round(17 - i * 0.45);
    const yTop = Math.round(10 - i * 0.35);
    const yBot = -Math.round(8 - i * 0.3);
    if (xOuter > xInner) {
      g.symFillBoxX(xInner, yBot, z0, xOuter, yTop, z1, i > 14 ? MAT.HULL_MID : MAT.HULL_LIGHT);
      if (i % 3 === 0) {
        g.symFillBoxX(xInner, -1, z0, xInner + 1, 1, z1, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);
      }
    }
  }
  // Open central tuning-fork channel with transverse sensor bridge
  g.clearBox(-5, -10, 32, 5, 12, 107);
  g.fillBox(-6, -2, 52, 6, 2, 56, MAT.BRONZE_TRIM);
  g.fillBox(-4, -1, 26, 4, 3, 33, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);

  // Low-profile swept bridge dorsal spine (Z: -28..+22)
  g.fillBox(-7, 13, -28, 7, 18, 22, MAT.HULL_LIGHT);
  g.fillBox(-4, 15, 14, 4, 18, 24, MAT.GLASS_CYAN);

  // Outstretched lateral Missile Launch Pods (外伸的导弹发射部, X: +-16..+-46, Z: -48..+34)
  // Connected via stepped wing pylons
  for (let s = 0; s < 5; s++) {
    const x0 = 13 + s * 3;
    const x1 = x0 + 4;
    const z0 = -40 + s * 2;
    const z1 = 28 - s * 3;
    g.symFillBoxX(x0, -4, z0, x1, 5, z1, MAT.DARK_MECH);
    g.symFillBoxX(x0, 2, z0 + 4, x1, 7, z1 - 4, MAT.HULL_MID);
  }

  // Outer Missile Pod Boxes (X: +-26..+-45, Z: -46..+32, Y: -8..+10)
  g.symFillBoxX(26, -7, -46, 45, 9, 30, MAT.HULL_LIGHT);
  g.symFillBoxX(25, -8, -42, 46, -5, 26, MAT.HULL_MID);
  g.symFillBoxX(43, -4, -38, 47, 6, 22, MAT.BRONZE_TRIM);
  // Forward tapered tips on missile pods
  for (let i = 0; i < 5; i++) {
    g.symFillBoxX(28 + i, -5 + i, 30 + i * 3, 43 - i, 7 - i, 33 + i * 3, MAT.HULL_MID);
  }

  // Carve rhythmic rows of open Missile Launch Cells (成排的槽列、开口与导弹)
  const missileCells = [];
  for (let row = 0; row < 6; row++) {
    const cz = -34 + row * 10;
    for (const colX of [31, 39]) {
      // Carve vertical/forward-canted open cell shaft on +X and -X pods
      g.symClearBoxX(colX - 2, 0, cz - 3, colX + 2, 10, cz + 3);
      g.symFillBoxX(colX - 3, 8, cz - 4, colX + 3, 10, cz + 4, MAT.DARK_MECH);
      // Physical voxel missile warhead seated inside each cell!
      g.symFillBoxX(colX - 1, 1, cz - 1, colX + 1, 6, cz + 1, MAT.HULL_LIGHT);
      g.symFillBoxX(colX - 1, 6, cz - 1, colX + 1, 8, cz + 1, MAT.EMIT_AMBER, EMIT_GROUP.MUZZLE);

      missileCells.push([colX, 9, cz]);
      missileCells.push([-colX, 9, cz]);
    }
  }

  // Sleek tri-nozzle stern propulsion array (Z: -106..-88)
  g.fillBox(-22, -8, -102, 22, 8, -88, MAT.DARK_MECH);
  g.fillBox(-24, 6, -98, 24, 10, -86, MAT.HULL_MID);
  g.fillBox(-24, -10, -98, 24, -6, -86, MAT.HULL_MID);
  // Central + twin lateral thruster bells
  g.clearBox(-5, -5, -107, 5, 5, -94);
  g.fillBox(-6, -6, -105, 6, 6, -102, MAT.BRONZE_TRIM);
  g.clearBox(-4, -4, -107, 4, 4, -94);
  g.fillBox(-4, -4, -96, 4, 4, -93, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.THRUSTER);

  g.symClearBoxX(11, -5, -105, 20, 5, -93);
  g.symFillBoxX(10, -6, -103, 21, 6, -100, MAT.BRONZE_TRIM);
  g.symClearBoxX(12, -4, -105, 19, 4, -93);
  g.symFillBoxX(12, -4, -95, 19, 4, -92, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.THRUSTER);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
    missileCells,
    thrusters: [
      { pos: [0, 0, -104], radius: 5.5, length: 64 },
      { pos: [-15.5, 0, -102], radius: 5.0, length: 58 },
      { pos: [15.5, 0, -102], radius: 5.0, length: 58 },
    ],
  };
}

// ---------------------------------------------------------------------------
// 7. Colossal 1,120-Voxel Flagship (旗舰: Z: -560..+560, W: 304, H: 176)
//    Features:
//    - Twin-pronged stepped tuning-fork bow with through-voids (Z: +220..+560)
//    - Colossal Axial Main Beam Cannon with 6 sequential charge segments (Z: +130..+496)
//    - Broad armored hull zones, recessed dark trenches, connecting beams & ventral ribs
//    - Integrated open Starboard Through-Hangar (X: +36..+142, Y: -24..+38, Z: -180..+180)
//    - Integrated Dorsal Citadel & panoramic Bridge window frame (Z: +30..+182, Y: +44..+112)
//    - 7 monumental stepped rectangular-chamfered stern thruster bells (Z: -560..-340)
// ---------------------------------------------------------------------------
export function buildFlagshipModel() {
  const b = new SteppedVoxelBuilder(48000);

  // --- A. Core Longitudinal Spine & Ventral Keel (Z: -440..+250) ---
  // Note: Leave Starboard Through-Hangar cavity (X: +34..+148, Y: -24..+38, Z: -180..+180) open!
  b.box(-34, -36, -430, 34, 42, 240, MAT.DARK_STRUCT);

  // Port full lateral hull & Starboard lower/upper framing around the Through-Hangar
  // Port side (-X) solid stepped laminar armor (Z: -360..+230)
  b.steppedSpanZ(-360, 230, 12, (t, z0, z1) => {
    const swell = Math.sin(t * Math.PI);
    const outerX = Math.round(108 + swell * 42); // up to 150
    const midX = Math.round(74 + swell * 28);
    const topY = Math.round(36 + swell * 10);
    const botY = -Math.round(34 + swell * 12);

    // Port (-X) main armor slab (quiet broad plates broken every 72 voxels by expansion trenches)
    const isTrench = Math.abs(((z0 + 360) % 72) - 36) < 6;
    if (!isTrench) {
      b.box(-outerX, -18, z0, -34, topY - 6, z1, MAT.HULL_LIGHT);
      b.box(-midX, botY, z0, -30, topY, z1, MAT.HULL_LIGHT);
      // Recessed upper & lower laminar overlap plates
      b.box(-outerX + 10, topY - 6, z0 + 1, -40, topY + 2, z1 - 1, MAT.HULL_MID);
      b.box(-outerX - 4, -8, z0 + 2, -outerX, 10, z1 - 2, MAT.HULL_MID);
    } else {
      // Deep transverse dark trench + connecting structural beams + cyan seam glow
      b.box(-outerX + 8, botY + 6, z0, -34, topY - 8, z1, MAT.DARK_STRUCT);
      b.box(-outerX + 4, -4, z0 + 2, -40, 4, z1 - 2, MAT.BRONZE_TRIM);
      b.box(-outerX + 12, 12, z0 + 4, -44, 15, z1 - 4, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    }

    // Starboard (+X): outside Z: [-180..+180] match port; inside [-180..+180] frame the open Through-Hangar!
    const inHangarZ = z1 > -180 && z0 < 180;
    if (!inHangarZ) {
      if (!isTrench) {
        b.box(34, -18, z0, outerX, topY - 6, z1, MAT.HULL_LIGHT);
        b.box(30, botY, z0, midX, topY, z1, MAT.HULL_LIGHT);
        b.box(40, topY - 6, z0 + 1, outerX - 10, topY + 2, z1 - 1, MAT.HULL_MID);
      } else {
        b.box(34, botY + 6, z0, outerX - 8, topY - 8, z1, MAT.DARK_STRUCT);
        b.box(40, -4, z0 + 2, outerX - 4, 4, z1 - 2, MAT.BRONZE_TRIM);
      }
    } else {
      // Hangar roof armor slab (Y: +38..+48) & Hangar floor deck slab (Y: botY..-24)
      b.box(34, 38, z0, outerX, topY + 6, z1, isTrench ? MAT.HULL_MID : MAT.HULL_LIGHT);
      b.box(30, botY, z0, outerX, -24, z1, isTrench ? MAT.HULL_MID : MAT.HULL_LIGHT);
      // Hangar starboard mouth pillars outside Z: [-126..+126] so side portal is 252 voxels wide!
      if (z1 <= -126 || z0 >= 126) {
        b.box(134, -24, z0, outerX, 38, z1, MAT.HULL_MID);
        b.box(132, -20, z0 + 2, 136, 34, z1 - 2, MAT.BRONZE_TRIM);
      }
    }
  });

  // Starboard Hangar Mouth Stepped Armor Lintel & Runway Lip (机库口向内退让的阶面与导引边)
  b.box(134, 34, -132, 152, 42, 132, MAT.HULL_MID);
  b.box(138, 32, -126, 148, 35, 126, MAT.BRONZE_TRIM);
  b.box(134, -28, -132, 154, -22, 132, MAT.HULL_MID);
  for (let z = -116; z <= 116; z += 24) {
    b.box(148, -23, z - 4, 153, -21, z + 4, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
  }

  // --- B. Ventral Keel Spine, Ribs & Recessed Radiator Bays (舰腹壳层、肋架与凹入结构) ---
  b.steppedSpanZ(-350, 220, 18, (t, z0, z1) => {
    const keelDepth = Math.round(52 + Math.sin(t * Math.PI) * 24); // down to Y = -76
    const keelW = Math.round(28 + Math.sin(t * Math.PI) * 16);
    b.box(-keelW, -keelDepth, z0, keelW, -34, z0 + 10, MAT.HULL_MID);
    // Recessed dark bay between ribs
    b.box(-keelW + 6, -keelDepth + 6, z0 + 10, keelW - 6, -34, z1, MAT.DARK_STRUCT);
    b.box(-keelW + 10, -keelDepth + 5, z0 + 12, keelW - 10, -keelDepth + 8, z1 - 2, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    // Lateral ventral diagonal rib buttresses
    b.symBoxX(keelW, -keelDepth + 10, z0 + 1, keelW + 22, -32, z0 + 9, MAT.DARK_MECH);
    b.symBoxX(keelW + 22, -keelDepth + 18, z0 + 2, keelW + 42, -28, z0 + 8, MAT.HULL_MID);
  });

  // --- C. Dorsal Stepped Spine & Command Citadel Exterior (凸起背脊与高低错落上层体块) ---
  // Aft dorsal stepped spine (Z: -340..+30)
  b.steppedSpanZ(-340, 30, 16, (t, z0, z1) => {
    const h = Math.round(54 + t * 22);
    const w = Math.round(56 - t * 8);
    b.box(-w, 40, z0, w, h, z1 - 3, MAT.HULL_LIGHT);
    b.box(-w + 10, h, z0 + 2, w - 10, h + 8, z1 - 5, MAT.HULL_MID);
    b.box(-14, 42, z1 - 3, 14, h + 4, z1, MAT.DARK_STRUCT);
    // Dorsal spine cyan energy conduit
    b.box(-4, h + 6, z0 + 3, 4, h + 10, z1 - 5, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
  });

  // Command Citadel Tower Shell framing the actual interior Bridge (X: -74..+74, Y: +44..+114, Z: +30..+184)
  // Left/Right outer armored citadel walls, stepped roof, and 112-voxel-wide Forward Panoramic Viewport!
  b.symBoxX(68, 44, 30, 82, 108, 180, MAT.HULL_LIGHT);
  b.symBoxX(74, 52, 42, 88, 96, 166, MAT.HULL_MID);
  b.symBoxX(66, 56, 174, 76, 98, 186, MAT.BRONZE_TRIM);
  // Citadel back bulkhead (Z: +26..+36)
  b.box(-74, 44, 24, 74, 110, 34, MAT.HULL_LIGHT);
  // Citadel stepped roof crown (Y: +106..+124)
  b.box(-76, 106, 28, 76, 114, 184, MAT.HULL_LIGHT);
  b.box(-54, 114, 40, 54, 121, 170, MAT.HULL_MID);
  b.box(-28, 121, 56, 28, 127, 150, MAT.HULL_LIGHT);
  b.box(-8, 127, 68, 8, 132, 136, MAT.BRONZE_TRIM);
  // Bridge Viewport Lower Sill & Upper Brow (leaves Y: +58..+94, X: -58..+58 open at Z = +178!)
  b.box(-68, 44, 172, 68, 58, 186, MAT.HULL_MID);
  b.box(-68, 94, 172, 68, 106, 188, MAT.HULL_MID);
  // Two slender angled mullion ribs framing the 116-voxel panoramic bridge opening without blocking center view
  b.symBoxX(34, 58, 176, 38, 94, 182, MAT.DARK_MECH);

  // --- D. Twin-Pronged Stepped Bow & Through-Voids (舰首双叉阶面与贯通空隙, Z: +210..+560) ---
  // Left & Right Colossal Lateral-Upper Tuning-Fork Prongs (Z: +210..+560)
  b.steppedSpanZ(210, 560, 6, (t, z0, z1) => {
    // Prongs narrow gracefully toward Z = +560 while keeping crisp 6-voxel & 1-voxel terraces
    const innerX = Math.round(36 + t * 14);
    const outerX = Math.round(124 - Math.pow(t, 1.15) * 62); // 124 -> 62
    if (outerX <= innerX + 4) return;

    const yUpperTop = Math.round(44 - t * 18);
    const yUpperBot = Math.round(8 + t * 4);
    const yLowerTop = -Math.round(6 + t * 4);
    const yLowerBot = -Math.round(42 - t * 16);

    // Periodic through-void gaps (贯通空隙分开相邻体块) every 54 voxels!
    const localZ = z0 - 210;
    const isVoidSlot = (localZ % 54) >= 42 && t < 0.86;

    // Upper prong blade
    b.symBoxX(innerX, yUpperBot, z0, outerX, yUpperTop, z1, t > 0.82 ? MAT.HULL_MID : MAT.HULL_LIGHT);
    // Stepped dorsal terrace ridge on upper prong
    if (!isVoidSlot && outerX - innerX > 16) {
      b.symBoxX(innerX + 6, yUpperTop, z0 + 1, outerX - 8, yUpperTop + 5, z1 - 1, MAT.HULL_MID);
    }

    // Lower prong blade
    b.symBoxX(innerX + 4, yLowerBot, z0, outerX - 4, yLowerTop, z1, t > 0.8 ? MAT.HULL_MID : MAT.HULL_LIGHT);

    // Connecting truss pillars across the horizontal through-gap between upper and lower prong blades
    if (!isVoidSlot && (localZ % 54) < 12) {
      b.symBoxX(innerX + 8, yLowerTop, z0, outerX - 12, yUpperBot, z1, MAT.DARK_MECH);
      b.symBoxX(outerX - 12, -3, z0 + 1, outerX - 8, 3, z1 - 1, MAT.BRONZE_TRIM);
    } else if (t < 0.88) {
      // Glowing cyan guide strip inside the prong inner cheek facing the Main Beam Cannon
      b.symBoxX(innerX - 1, yUpperBot + 2, z0 + 1, innerX + 1, yUpperBot + 5, z1 - 1, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    }
  });

  // Fine 2-voxel stepped prow spearhead tips (Z: +540..+560)
  for (let i = 0; i < 10; i++) {
    const z0 = 540 + i * 2;
    const xIn = 50 + Math.floor(i * 0.4);
    const xOut = 64 - i;
    if (xOut > xIn) {
      b.symBoxX(xIn, 12 + Math.floor(i * 0.4), z0, xOut, 25 - Math.floor(i * 0.6), z0 + 2, MAT.BRONZE_TRIM);
    }
  }

  // Ventral Forward Keel Chin Prong (Z: +210..+470) framing bottom of Main Beam Cannon
  b.steppedSpanZ(210, 470, 8, (t, z0, z1) => {
    const w = Math.round(28 - t * 18);
    const yBot = -Math.round(58 - t * 24);
    const yTop = -Math.round(30 - t * 6);
    if (w > 3) {
      b.box(-w, yBot, z0, w, yTop, z1, t > 0.75 ? MAT.HULL_MID : MAT.HULL_LIGHT);
      if ((z0 % 32) === 0) {
        b.box(-w - 2, yBot + 4, z0, w + 2, yTop - 2, z0 + 4, MAT.DARK_MECH);
      }
    }
  });

  // --- E. Flagship Axial Main Beam Cannon (旗舰光束主炮: Z: +150..+496) ---
  // Massive capacitor base nestled inside the central jaw cavity (Z: +150..+260)
  b.box(-32, -24, 150, 32, 26, 256, MAT.DARK_MECH);
  b.box(-28, -28, 166, 28, 30, 244, MAT.HULL_MID);
  b.symBoxX(28, -16, 174, 35, 18, 248, MAT.BRONZE_TRIM);

  // Extended quad-rail accelerator barrel (Z: +256..+496) with 6 sequential charge segments!
  const segLen = 38; // 6 segments * 38 = 228 voxels (Z: 260..488)
  for (let seg = 0; seg < 6; seg++) {
    const sz0 = 260 + seg * segLen;
    const sz1 = sz0 + segLen;
    const emitGrp = EMIT_GROUP.BEAM_SEG_1 + seg; // groups 1..6!

    // Upper, lower, and lateral armored accelerator rails framing the hollow glowing plasma bore
    b.box(-18, 12, sz0, 18, 24, sz1 - 3, MAT.HULL_LIGHT);
    b.box(-18, -24, sz0, 18, -12, sz1 - 3, MAT.HULL_LIGHT);
    b.symBoxX(14, -14, sz0, 26, 14, sz1 - 3, MAT.DARK_MECH);

    // Bronze magnetic confinement ring between segments
    b.box(-24, -22, sz1 - 5, 24, 22, sz1, MAT.BRONZE_TRIM);
    // Carve central bore by placing dark inner barrel walls & sequential glowing charge slots!
    b.box(-11, -11, sz0, 11, 11, sz1 - 5, MAT.DARK_STRUCT);
    // Visible sequential emissive charge slots on top, bottom, and sides of the cannon barrel!
    b.box(-8, 23, sz0 + 5, 8, 26, sz1 - 8, MAT.EMIT_CYAN, 1.0, emitGrp);
    b.box(-8, -26, sz0 + 5, 8, -23, sz1 - 8, MAT.EMIT_CYAN, 1.0, emitGrp);
    b.symBoxX(25, -6, sz0 + 5, 28, 6, sz1 - 8, MAT.EMIT_CYAN, 1.0, emitGrp);
    b.symBoxX(11, -5, sz0 + 4, 14, 5, sz1 - 7, MAT.EMIT_WHITE_CYAN, 1.0, emitGrp);
  }

  // Deep Recessed Main Beam Emitter Maw (Z: +468..+498) built with 1-voxel XY raster steps
  b.extrudeRasterXY(-28, -28, 56, 56, 486, 498, (x, y) => {
    const r = Math.hypot(x, y);
    if (r < 12) return null; // deep open emitter throat!
    if (r < 15) return { mat: MAT.EMIT_WHITE_CYAN, group: EMIT_GROUP.BEAM_SEG_6 };
    if (r < 20) return MAT.BRONZE_TRIM;
    if (Math.abs(x) < 25 && Math.abs(y) < 25 && (Math.abs(x) > 15 || Math.abs(y) > 15)) {
      return MAT.DARK_MECH;
    }
    return null;
  });
  // Recessed glowing emitter core at Z = +476..+486
  b.box(-12, -12, 474, 12, 12, 486, MAT.EMIT_WHITE_CYAN, 1.0, EMIT_GROUP.BEAM_SEG_6);

  // --- F. Recessed Multi-Tiered Stern & 7 Monumental Thruster Chambers (舰尾, Z: -560..-360) ---
  b.steppedSpanZ(-485, -360, 10, (t, z0, z1) => {
    // t = 0 at -485 (aft) -> 1 at -360 (fwd)
    const w = Math.round(108 + t * 34);
    const h = Math.round(48 + t * 14);
    b.box(-w, -h, z0, w, h, z1, t < 0.3 ? MAT.HULL_MID : MAT.HULL_LIGHT);
    b.symBoxX(w - 10, -14, z0 + 2, w + 6, 14, z1 - 2, MAT.DARK_MECH);
  });

  // Helper to sculpt a 1-voxel-stepped rectangular-chamfered deep engine bell
  const thrusterDefs = [
    // 1 Colossal Central Main Drive
    { cx: 0, cy: 0, hw: 34, hh: 28, zRim: -560, depth: 72, plumeR: 28, plumeL: 260 },
    // 4 Heavy Inner Flanking Drives (upper/lower port & starboard)
    { cx: -66, cy: 20, hw: 22, hh: 16, zRim: -540, depth: 56, plumeR: 17, plumeL: 190 },
    { cx: 66, cy: 20, hw: 22, hh: 16, zRim: -540, depth: 56, plumeR: 17, plumeL: 190 },
    { cx: -66, cy: -20, hw: 22, hh: 16, zRim: -540, depth: 56, plumeR: 17, plumeL: 190 },
    { cx: 66, cy: -20, hw: 22, hh: 16, zRim: -540, depth: 56, plumeR: 17, plumeL: 190 },
    // 2 Wide Outer Wing Trim Drives
    { cx: -112, cy: 0, hw: 16, hh: 14, zRim: -514, depth: 46, plumeR: 13, plumeL: 150 },
    { cx: 112, cy: 0, hw: 16, hh: 14, zRim: -514, depth: 46, plumeR: 13, plumeL: 150 },
  ];

  for (const td of thrusterDefs) {
    const { cx, cy, hw, hh, zRim, depth } = td;
    const zBack = zRim + depth;
    // Outer stepped cowling collar
    b.extrudeRasterXY(cx - hw - 6, cy - hh - 6, (hw + 6) * 2, (hh + 6) * 2, zRim + 10, zBack, (x, y) => {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const cham = dx + dy;
      if (dx <= hw - 4 && dy <= hh - 4 && cham <= hw + hh - 10) return null; // deep dark throat
      if (dx <= hw + 4 && dy <= hh + 4 && cham <= hw + hh + 2) {
        return dx >= hw || dy >= hh ? MAT.HULL_MID : MAT.DARK_STRUCT;
      }
      return null;
    });
    // Stepped bronze & dark rim lip at zRim..zRim+10
    b.extrudeRasterXY(cx - hw - 4, cy - hh - 4, (hw + 4) * 2, (hh + 4) * 2, zRim, zRim + 10, (x, y) => {
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const cham = dx + dy;
      if (dx <= hw - 3 && dy <= hh - 3 && cham <= hw + hh - 8) return null;
      if (dx <= hw + 2 && dy <= hh + 2 && cham <= hw + hh - 1) {
        return dx >= hw - 1 || dy >= hh - 1 ? MAT.BRONZE_TRIM : MAT.DARK_MECH;
      }
      return null;
    });
    // Deep recessed blazing plasma throat & inner dark vanes
    b.box(cx - hw + 5, cy - hh + 5, zBack - 14, cx + hw - 5, cy + hh - 5, zBack - 4, MAT.EMIT_WHITE_CYAN, 1.0, EMIT_GROUP.THRUSTER);
    b.box(cx - 2, cy - hh + 4, zRim + 14, cx + 2, cy + hh - 4, zBack - 14, MAT.DARK_MECH);
    b.box(cx - hw + 4, cy - 2, zRim + 14, cx + hw - 4, cy + 2, zBack - 14, MAT.DARK_MECH);
  }

  // --- G. Flagship Pulse Turret Mounts (6 hull-stepped + 6 orbital hover platforms!) ---
  const pulseTurretMounts = [
    // 6 Hull-stepped dorsal & cheek barbettes
    { pos: [-54, 48, 200], yaw: -0.12, pitch: 0.04, hover: false },
    { pos: [54, 48, 200], yaw: 0.12, pitch: 0.04, hover: false },
    { pos: [-96, 36, 40], yaw: -0.18, pitch: 0.05, hover: false },
    { pos: [96, 52, 40], yaw: 0.18, pitch: 0.05, hover: false },
    { pos: [-88, 38, -150], yaw: -0.16, pitch: 0.06, hover: false },
    { pos: [88, 50, -150], yaw: 0.16, pitch: 0.06, hover: false },
    // 6 Suspended orbital hover-turrets framing the Flagship's outer layer!
    { pos: [-142, 66, 150], yaw: -0.08, pitch: -0.03, hover: true },
    { pos: [142, 66, 150], yaw: 0.08, pitch: -0.03, hover: true },
    { pos: [-168, 24, -30], yaw: -0.14, pitch: 0.02, hover: true },
    { pos: [176, 54, -30], yaw: 0.14, pitch: -0.02, hover: true },
    { pos: [-138, -46, 110], yaw: -0.1, pitch: 0.08, hover: true },
    { pos: [138, -46, 110], yaw: 0.1, pitch: 0.08, hover: true },
  ];

  // Add stepped structural barbettes under the 6 hull-mounted turrets
  for (const tm of pulseTurretMounts) {
    if (!tm.hover) {
      const [tx, ty, tz] = tm.pos;
      b.box(tx - 14, ty - 14, tz - 16, tx + 14, ty - 4, tz + 14, MAT.HULL_MID);
      b.box(tx - 11, ty - 5, tz - 12, tx + 11, ty - 2, tz + 10, MAT.BRONZE_TRIM);
    }
  }

  const meshes = b.finalize();
  return {
    opaque: meshes.opaque,
    glass: meshes.glass,
    mainCannonMuzzle: [0, 0, 492],
    pulseTurretMounts,
    thrusters: thrusterDefs.map((d) => ({
      pos: [d.cx, d.cy, d.zRim + 12],
      radius: d.plumeR,
      length: d.plumeL,
    })),
  };
}

// ---------------------------------------------------------------------------
// 8. Hull-Conforming Translucent Energy Shield Envelope Mesh
//    Smooth/faceted sculpted shell echoing the fleet's dual-prong silhouette
//    Vertex layout: pos(3), normal(3), uvLongAngle(2) -> 8 floats/vert
// ---------------------------------------------------------------------------
export function buildShieldEnvelopeMesh(rx, ry, rz, forkPinch = 0.28, uSegs = 40, vSegs = 28) {
  const verts = [];
  const indices = [];

  function samplePoint(uNorm, vAngle) {
    // uNorm: -1 (stern) -> +1 (bow)
    const z = uNorm * rz;
    // Taper smoothly at bow and stern, with subtle dual-prong cheek broadening forward
    const env = Math.pow(Math.max(0.001, 1 - uNorm * uNorm), 0.42);
    const bowFlare = 1.0 + 0.14 * Math.max(0, uNorm) * (1 - uNorm);
    const cosV = Math.cos(vAngle);
    const sinV = Math.sin(vAngle);

    // Subtle tuning-fork waist indentation along top/bottom centerline near bow
    const forkIndent =
      1.0 - forkPinch * Math.max(0, uNorm - 0.15) * Math.pow(Math.abs(sinV), 2.0);
    const x = rx * env * bowFlare * cosV;
    const y = ry * env * forkIndent * sinV;
    return [x, y, z];
  }

  for (let iu = 0; iu <= uSegs; iu++) {
    const t = iu / uSegs;
    const uNorm = mix(-1.0, 1.0, t);
    for (let iv = 0; iv <= vSegs; iv++) {
      const s = iv / vSegs;
      const ang = s * Math.PI * 2;
      const p = samplePoint(uNorm, ang);

      // Finite-difference smooth outward normal
      const du = 0.015;
      const dv = 0.04;
      const pu1 = samplePoint(clamp(uNorm + du, -1, 1), ang);
      const pu0 = samplePoint(clamp(uNorm - du, -1, 1), ang);
      const pv1 = samplePoint(uNorm, ang + dv);
      const pv0 = samplePoint(uNorm, ang - dv);

      const tx = pv1[0] - pv0[0], ty = pv1[1] - pv0[1], tz = pv1[2] - pv0[2];
      const bx = pu1[0] - pu0[0], by = pu1[1] - pu0[1], bz = pu1[2] - pu0[2];
      let nx = ty * bz - tz * by;
      let ny = tz * bx - tx * bz;
      let nz = tx * by - ty * bx;
      // Ensure outward normal
      if (nx * p[0] + ny * p[1] + nz * p[2] < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }
      const nl = Math.hypot(nx, ny, nz) || 1;
      verts.push(p[0], p[1], p[2], nx / nl, ny / nl, nz / nl, uNorm, s);
    }
  }

  const row = vSegs + 1;
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * row + iv;
      const b = a + 1;
      const c = a + row + 1;
      const d = a + row;
      indices.push(a, b, c, a, c, d);
    }
  }

  return {
    vertices: new Float32Array(verts),
    indices: new Uint32Array(indices),
    indexCount: indices.length,
  };
}
