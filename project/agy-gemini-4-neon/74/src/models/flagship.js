// Flagship ("Sovereign Cleft-Bearer") — 1,120 voxels long (Z: -560..+560)
// Max width: 420 voxels (X: -210..+210), Max height: 244 voxels (Y: -112..+132)
// Unified Fleet Design Language: Twin-pronged split prow, terraced ceramic-titanium
// armor plates over deep basalt-indigo trenches, anodized bronze collars, recessed
// cyan energy clefts, and molten amber tactical trim.
// Also exports the separate high-detail Voxel Pulse Turret (mounted & hovering).

import { VoxelBoxBuilder, SparseVoxelGrid, mergeMeshes } from '../voxel.js';
import { MAT, MAT_ID } from '../palette.js';

// Exact thruster nozzle metadata for volumetric plumes & dynamic stern lighting
export const FLAGSHIP_THRUSTERS = [
  { pos: [0, 0, -556],     radius: 33, length: 245, power: 1.0 },  // Colossal main drive
  { pos: [76, 4, -538],    radius: 21, length: 185, power: 0.85 }, // Port inner heavy
  { pos: [-76, 4, -538],   radius: 21, length: 185, power: 0.85 }, // Starboard inner heavy
  { pos: [134, -8, -504],  radius: 15, length: 145, power: 0.70 }, // Port flank booster
  { pos: [-134, -8, -504], radius: 15, length: 145, power: 0.70 }, // Starboard flank booster
  { pos: [44, -46, -522],  radius: 14, length: 135, power: 0.65 }, // Port ventral drive
  { pos: [-44, -46, -522], radius: 14, length: 135, power: 0.65 }, // Starboard ventral drive
];

// Exact 16 Pulse Turret positions: 8 dorsal plinth-mounted + 8 hovering flank platforms
export const FLAGSHIP_PULSE_MOUNTS = [
  // Dorsal terraced ridge batteries (mounted on solid armored plinths)
  { pos: [44, 62, 210],    floating: false, phase: 0 },
  { pos: [-44, 62, 210],   floating: false, phase: 1 },
  { pos: [66, 56, 130],    floating: false, phase: 2 },
  { pos: [-66, 56, 130],   floating: false, phase: 3 },
  { pos: [78, 56, -40],    floating: false, phase: 4 },
  { pos: [-78, 56, -40],   floating: false, phase: 5 },
  { pos: [64, 64, -185],   floating: false, phase: 6 },
  { pos: [-64, 64, -185],  floating: false, phase: 7 },
  // Hovering tactical pulse platforms flanking bow & outriggers with clear standoff
  { pos: [135, 34, 345],   floating: true,  phase: 1 },
  { pos: [-135, 34, 345],  floating: true,  phase: 2 },
  { pos: [165, 22, 215],   floating: true,  phase: 3 },
  { pos: [-165, 22, 215],  floating: true,  phase: 4 },
  { pos: [232, 16, 40],    floating: true,  phase: 5 },
  { pos: [-232, 16, 40],   floating: true,  phase: 6 },
  { pos: [224, -18, -120], floating: true,  phase: 7 },
  { pos: [-224, -18, -120],floating: true,  phase: 0 },
];

// Spinal Beam Cannon muzzle & charging slot positions in flagship local space
export const FLAGSHIP_SPINAL_MUZZLE = [0, 2, 528];
export const FLAGSHIP_SPINAL_BREECH = [0, 2, 120];

// Port-side cavernous Hangar Opening bounds (aligned seamlessly with interior hangar)
// Camera glides straight through X = +134, Z in [+32..+146], Y in [-24..+26]
export const FLAGSHIP_HANGAR_MOUTH = {
  xOuter: 134,
  zMin: 26,
  zMax: 150,
  yMin: -26,
  yMax: 28,
};

export function buildFlagship() {
  const b = new VoxelBoxBuilder({ cellSize: 28, computeContactAO: true });

  // ==========================================================================
  // 1. CORE STRUCTURAL SPINE & RECESSED INNER CHASSIS (Z: -470 .. +260)
  // ==========================================================================
  // Deep basalt structural core leaving a true 380-voxel hollow port-side hangar
  // cavity (X: +18..+134, Z: -216..+168, Y: -36..+40) so HangarBay physically nests inside!
  // Central & starboard structural core
  b.box(-48, -42, -460, 18, 44, 240, MAT.FRAME_DARK, 0.80);
  // Port (+X) solid core ONLY aft and fore of the 380-voxel hangar bay
  b.box(18, -42, -460, 48, 44, -216, MAT.FRAME_DARK, 0.80);
  b.box(18, -42, 168, 48, 44, 240, MAT.FRAME_DARK, 0.80);
  // Starboard (-X) solid mid-core backing
  b.box(-128, -36, -340, -48, 38, 200, MAT.FRAME_DARK, 0.82);
  // Port (+X) outer backing aft & fore of the open hangar bay
  b.box(48, -36, -340, 128, 38, -216, MAT.FRAME_DARK, 0.82);
  b.box(48, -36, 168, 128, 38, 200, MAT.FRAME_DARK, 0.82);
  // Port exterior wall closing the aft half of the hangar (Z: -216 .. +22) with armored gallery slits
  b.box(130, -34, -216, 138, 36, 22, MAT.ARMOR_MID, 0.88);
  for (let z = -195; z <= -5; z += 34) {
    b.box(136, -14, z, 142, 14, z + 14, MAT.FRAME_RIB, 0.88);
    b.box(138, -3, z + 4, 143, 3, z + 10, MAT.GLOW_AMBER, 1.0);
  }
  // Port Hangar Mouth architectural shroud, amber approach rails & cantilevered brow
  b.box(128, 32, 18, 150, 44, 166, MAT.ARMOR_LIGHT, 0.96);      // Upper cantilevered brow
  b.box(130, 28, 22, 154, 33, 162, MAT.TRIM_BRONZE, 0.98);      // Bronze mouth upper lip
  b.box(128, -42, 18, 148, -30, 166, MAT.ARMOR_MAIN, 0.92);     // Lower landing lip apron
  b.box(132, -31, 24, 150, -29, 160, MAT.GLOW_AMBER, 1.0);      // Glowing amber landing threshold
  b.box(124, -34, 14, 146, 36, 26, MAT.ARMOR_MAIN, 0.90);       // Aft mouth jamb pillar
  b.box(124, -34, 158, 146, 36, 172, MAT.ARMOR_MAIN, 0.90);     // Fore mouth jamb pillar
  b.box(140, -24, 18, 147, 26, 23, MAT.TRIM_BRONZE, 0.96);      // Vertical bronze beacon jamb
  b.box(140, -24, 161, 147, 26, 166, MAT.TRIM_BRONZE, 0.96);

  // Starboard (-X) matching armored docking recess & deep structural bay (keeps balanced silhouette!)
  b.box(-142, -32, 20, -126, 34, 158, MAT.FRAME_DEEP, 0.76);
  b.box(-148, 28, 18, -128, 40, 158, MAT.ARMOR_LIGHT, 0.95);
  b.box(-146, -38, 18, -128, -26, 158, MAT.ARMOR_MAIN, 0.92);
  b.box(-144, -30, 14, -124, 34, 26, MAT.ARMOR_MAIN, 0.90);
  b.box(-144, -30, 150, -124, 34, 164, MAT.ARMOR_MAIN, 0.90);
  for (let z = 34; z <= 140; z += 22) {
    b.box(-140, -24, z, -130, 24, z + 8, MAT.FRAME_RIB, 0.84);
    b.box(-141, -10, z + 10, -134, 10, z + 14, MAT.GLOW_CYAN_LO, 1.0);
  }

  // ==========================================================================
  // 2. MONUMENTAL TWIN-PRONGED SPLIT BOW (Z: +190 .. +560)
  // ==========================================================================
  // Two towering forward ceramic-titanium mandibles stepping cleanly on integer voxel terraces,
  // framing the central canyon (X: -32..+32) where the giant Spinal Beam Cannon sits.
  b.steppedTaperZ(190, 560, 16, (u, z, zn) => {
    const innerX = Math.round(34 - u * 8);
    const outerX = Math.round(132 - Math.pow(u, 1.25) * 78);
    const topY = Math.round(44 - u * 16);
    const botY = Math.round(-40 + u * 18);
    return { x0: innerX, y0: botY, x1: outerX, y1: topY, mat: MAT.FRAME_DARK, aoBias: 0.82 };
  }, MAT.FRAME_DARK, true);

  // Stepped upper ceramic armor plates over the twin prongs (leaving deep recessed energy clefts!)
  b.steppedTaperZ(200, 554, 14, (u) => {
    const innerX = Math.round(38 - u * 8);
    const outerX = Math.round(126 - Math.pow(u, 1.22) * 72);
    const topY = Math.round(52 - u * 18);
    const botY = topY - 12;
    const mat = u > 0.72 ? MAT.ARMOR_LIGHT : MAT.ARMOR_MAIN;
    return { x0: innerX, y0: botY, x1: outerX, y1: topY, mat, aoBias: 0.96 };
  }, MAT.ARMOR_MAIN, true);

  // Stepped lower ceramic armor keel plates on the twin prongs
  b.steppedTaperZ(210, 548, 16, (u) => {
    const innerX = Math.round(36 - u * 6);
    const outerX = Math.round(118 - Math.pow(u, 1.25) * 66);
    const botY = Math.round(-48 + u * 22);
    return { x0: innerX, y0: botY, x1: outerX, y1: botY + 11, mat: MAT.ARMOR_MID, aoBias: 0.86 };
  }, MAT.ARMOR_MID, true);

  // Outer stepped flank cheek-armor terraces along the bow prongs (crisp multi-layer silhouette!)
  b.steppedTaperZ(220, 520, 20, (u) => {
    const outerX = Math.round(138 - Math.pow(u, 1.2) * 78);
    return {
      x0: outerX - 12,
      y0: Math.round(-22 + u * 8),
      x1: outerX + 6,
      y1: Math.round(28 - u * 10),
      mat: MAT.ARMOR_LIGHT,
      aoBias: 0.94,
    };
  }, MAT.ARMOR_LIGHT, true);

  // Sharp anodized bronze prow nose-tips & inner canyon rim collars
  b.boxSymX(24, -22, 544, 52, 26, 560, MAT.ARMOR_LIGHT, 0.98);
  b.boxSymX(26, -16, 554, 46, 20, 564, MAT.TRIM_BRONZE, 1.0); // Iconic twin prow spear tips (564 -> 1124 total!)
  b.boxSymX(26, 20, 310, 34, 28, 544, MAT.TRIM_BRONZE, 0.96);
  b.boxSymX(26, -24, 310, 34, -16, 544, MAT.TRIM_DARK_BR, 0.90);

  // Inner bow canyon recessed glowing cyan energy guide rails & dark cross-ribs
  b.boxSymX(28, -2, 230, 32, 6, 534, MAT.GLOW_CYAN, 1.0);
  for (let z = 236; z <= 516; z += 32) {
    // Deep recessed vertical canyon rib columns
    b.boxSymX(26, -26, z, 36, 32, z + 10, MAT.FRAME_RIB, 0.84);
    b.boxSymX(24, -8, z + 2, 28, 12, z + 8, MAT.TRIM_BRONZE, 0.95);
    // Transverse dorsal armor notches & vents along bow prong top
    const u = (z - 200) / 360;
    const xMid = Math.round(80 - u * 38);
    const yTop = Math.round(52 - u * 18);
    b.boxSymX(xMid - 12, yTop - 2, z + 6, xMid + 14, yTop + 4, z + 14, MAT.FRAME_RIB, 0.86);
    b.boxSymX(xMid - 8, yTop, z + 16, xMid + 10, yTop + 3, z + 20, MAT.GLOW_CYAN_LO, 1.0);
  }

  // Three monumental transverse dorsal arch bridges spanning across the bow spinal canyon!
  for (const bz of [255, 345, 435]) {
    const u = (bz - 200) / 360;
    const yBridge = Math.round(48 - u * 14);
    const xSpan = Math.round(52 - u * 12);
    b.box(-xSpan, yBridge, bz, xSpan, yBridge + 10, bz + 16, MAT.ARMOR_MAIN, 0.94);
    b.box(-xSpan + 10, yBridge - 4, bz + 3, xSpan - 10, yBridge + 1, bz + 13, MAT.FRAME_RIB, 0.80);
    b.box(-14, yBridge + 8, bz + 2, 14, yBridge + 13, bz + 14, MAT.TRIM_BRONZE, 0.98);
    b.box(-8, yBridge - 5, bz + 6, 8, yBridge - 2, bz + 10, MAT.GLOW_CYAN, 1.0);
  }

  // ==========================================================================
  // 3. COLOSSAL SPINAL BEAM MAIN CANNON (Z: +90 .. +528, 438 voxels long!)
  // ==========================================================================
  // Heavy armored breech housing embedded into forward hull
  b.box(-30, -28, 90, 30, 36, 232, MAT.FRAME_RIB, 0.84);
  b.box(-24, 34, 105, 24, 46, 224, MAT.ARMOR_MID, 0.90);
  b.boxSymX(24, -22, 110, 36, 30, 220, MAT.TRIM_DARK_BR, 0.92);
  // Twin upper & lower massive stepped accelerator rails extending to Z = +520
  b.box(-18, 12, 220, 18, 24, 514, MAT.FRAME_SLATE, 0.88);
  b.box(-18, -20, 220, 18, -8, 514, MAT.FRAME_SLATE, 0.84);
  b.boxSymX(14, -14, 220, 22, 18, 506, MAT.ARMOR_MID, 0.90);
  // Deep dark inner accelerator trough
  b.box(-12, -10, 220, 12, 14, 516, MAT.FRAME_DEEP, 0.65);
  // 9 progressive glowing charging rings + translucent crystal focusing baffles!
  for (let i = 0; i < 9; i++) {
    const cz = 240 + i * 30;
    // Stepped bronze-and-basalt containment collar around barrel
    b.box(-23, 14, cz, 23, 27, cz + 12, MAT.TRIM_BRONZE, 0.94);
    b.box(-23, -23, cz, 23, -10, cz + 12, MAT.TRIM_DARK_BR, 0.88);
    b.boxSymX(18, -18, cz, 25, 22, cz + 12, MAT.FRAME_RIB, 0.86);
    // Event-modulated WEAPON_SLOT glowing core segments (light up sequentially in shader!)
    b.box(-11, -7, cz + 2, 11, 11, cz + 10, MAT.WEAPON_SLOT, 1.0);
    // Translucent cyan focusing crystal voxel panes between collars
    b.box(-9, -5, cz + 15, 9, 9, cz + 21, MAT.GLASS_CYAN, 1.0);
  }
  // Colossal Emitter Maw at Z = +506 .. +528
  b.steppedRing(0, 2, 512, 'z', 14, 24, 0, 16, MAT.TRIM_BRONZE, { step: 3, radialSteps: 20 });
  b.steppedRing(0, 2, 504, 'z', 18, 27, 0, 12, MAT.ARMOR_LIGHT, { step: 3, radialSteps: 20 });
  b.box(-10, -8, 506, 10, 12, 522, MAT.WEAPON_SLOT, 1.0); // Deep incandescent emitter heart

  // ==========================================================================
  // 4. BROAD MIDSHIP TERRACED ARMOR PLATES & RECESSED TRENCHES (Z: -330 .. +210)
  // ==========================================================================
  // Large, quiet ceramic dorsal armor decks separated by deep recessed dark transverse trenches
  const dorsalSections = [
    { z0: 112, z1: 204, x0: 36, x1: 126, y0: 38, y1: 54, mat: MAT.ARMOR_MAIN },
    { z0: -8,  z1: 96,  x0: 52, x1: 132, y0: 40, y1: 54, mat: MAT.ARMOR_LIGHT },
    { z0: -140,z1: -24, x0: 58, x1: 136, y0: 40, y1: 54, mat: MAT.ARMOR_MAIN },
    { z0: -268,z1: -158,x0: 48, x1: 130, y0: 38, y1: 52, mat: MAT.ARMOR_MID },
    { z0: -348,z1: -282,x0: 36, x1: 114, y0: 36, y1: 48, mat: MAT.ARMOR_MAIN },
  ];
  for (const s of dorsalSections) {
    // Main broad stepped slab
    b.boxSymX(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, s.mat, 0.94);
    // Raised inner terrace step
    b.boxSymX(s.x0 + 8, s.y1, s.z0 + 8, s.x1 - 14, s.y1 + 6, s.z1 - 8, MAT.ARMOR_LIGHT, 0.98);
    // Crisp bronze trim lip along forward edge
    b.boxSymX(s.x0 + 12, s.y1 + 4, s.z1 - 10, s.x1 - 18, s.y1 + 7, s.z1 - 4, MAT.TRIM_BRONZE, 0.98);
  }

  // Deep transverse recessed trenches between dorsal sections (exposed ribs, girders & cyan seam lights!)
  for (const tz of [100, -18, -152, -276]) {
    b.boxSymX(34, 30, tz, 134, 42, tz + 12, MAT.FRAME_DEEP, 0.70);
    for (let rx = 44; rx <= 122; rx += 20) {
      b.boxSymX(rx, 34, tz - 2, rx + 7, 46, tz + 14, MAT.FRAME_RIB, 0.85);
    }
    b.boxSymX(40, 35, tz + 4, 128, 39, tz + 8, MAT.GLOW_CYAN_LO, 1.0);
  }

  // Dorsal Pulse Turret armored mounting plinths (matching FLAGSHIP_PULSE_MOUNTS[0..7])
  for (let i = 0; i < 8; i++) {
    const m = FLAGSHIP_PULSE_MOUNTS[i].pos;
    const x = Math.abs(m[0]);
    if (m[0] > 0) {
      b.boxSymX(x - 16, 46, m[2] - 18, x + 16, m[1] - 4, m[2] + 18, MAT.FRAME_RIB, 0.88);
      b.boxSymX(x - 12, m[1] - 6, m[2] - 14, x + 12, m[1] - 1, m[2] + 14, MAT.TRIM_BRONZE, 0.96);
    }
  }

  // ==========================================================================
  // 5. CANTILEVERED OUTRIGGER WING-SHIELDS (X: ±134 .. ±216, Z: -265 .. +24)
  // ==========================================================================
  // Swept detached layered wing-shields suspended across open space gaps aft of
  // the cavernous Hangar Mouth (Z: +24..+158), framing the open launch corridor!
  for (const pz of [-225, -130, -34]) {
    b.boxSymX(126, -16, pz, 164, 18, pz + 20, MAT.FRAME_RIB, 0.84);
    b.boxSymX(130, 14, pz + 3, 160, 22, pz + 17, MAT.TRIM_BRONZE, 0.96);
    b.boxSymX(134, -4, pz + 6, 158, 4, pz + 14, MAT.GLOW_CYAN_LO, 1.0);
  }
  // Swept terraced outer wing armor shells framing the mid-aft flank
  b.steppedTaperZ(-268, 12, 16, (u) => {
    const wingOut = Math.round(176 + Math.sin(u * Math.PI) * 40);
    const wingIn = Math.round(154 + (u > 0.7 ? (u - 0.7) * 16 : 0));
    const h = Math.round(15 + Math.sin(u * Math.PI) * 18);
    return {
      x0: wingIn,
      y0: -h,
      x1: wingOut,
      y1: h + 6,
      mat: u > 0.55 ? MAT.ARMOR_LIGHT : MAT.ARMOR_MAIN,
      aoBias: 0.94,
    };
  }, MAT.ARMOR_MAIN, true);

  // Outer wing-shield recessed cyan energy trench & bronze edge trim
  b.boxSymX(202, -6, -210, 216, 8, -22, MAT.FRAME_DARK, 0.82);
  b.boxSymX(210, -3, -196, 218, 3, -30, MAT.GLOW_CYAN, 1.0);
  b.boxSymX(182, 20, -195, 200, 28, -32, MAT.ARMOR_LIGHT, 0.98);
  b.boxSymX(186, 26, -180, 196, 30, -42, MAT.TRIM_BRONZE, 0.98);
  // Swept forward wing tips terminating right at the aft edge of the open hangar mouth
  b.boxSymX(158, -10, 8, 178, 14, 34, MAT.ARMOR_LIGHT, 0.96);
  b.boxSymX(162, -5, 30, 174, 9, 46, MAT.TRIM_BRONZE, 1.0);
  // Separate forward cheek-canard blade ahead of the hangar mouth (Z: +166..+246)
  b.boxSymX(126, -12, 166, 168, 14, 218, MAT.ARMOR_MAIN, 0.92);
  b.boxSymX(138, -8, 212, 162, 10, 248, MAT.ARMOR_LIGHT, 0.96);
  b.boxSymX(144, -4, 244, 156, 6, 262, MAT.TRIM_BRONZE, 1.0);

  // ==========================================================================
  // 6. DORSAL TERRACED CITADEL & COMMAND BRIDGE SUPERSTRUCTURE (Z: -175 .. +112)
  // ==========================================================================
  // Tier 1 Citadel Base
  b.box(-56, 42, -176, 56, 68, 108, MAT.FRAME_DARK, 0.82);
  b.boxSymX(22, 54, -168, 60, 72, 96, MAT.ARMOR_MAIN, 0.94);
  b.box(-26, 64, -164, 26, 76, 98, MAT.ARMOR_MID, 0.92);
  // Tier 2 Command Deck
  b.box(-44, 72, -132, 44, 96, 104, MAT.FRAME_RIB, 0.86);
  b.boxSymX(18, 76, -126, 48, 98, 96, MAT.ARMOR_LIGHT, 0.96);
  // Wide Panoramic Bridge Deck & Glowing Front Viewport (Z = +102, Y = +84..+106)
  b.box(-52, 82, 52, 52, 114, 108, MAT.ARMOR_MAIN, 0.96);
  b.box(-46, 86, 104, 46, 104, 110, MAT.GLASS_DARK, 1.0);     // Translucent voxel panoramic bridge glass
  b.box(-42, 90, 101, 42, 96, 105, MAT.GLOW_CYAN, 1.0);       // Warm-cyan illuminated bridge interior
  b.box(-54, 110, 48, 54, 118, 114, MAT.ARMOR_LIGHT, 0.98);   // Cantilevered bridge brow overhang
  b.box(-50, 116, 104, 50, 120, 116, MAT.TRIM_BRONZE, 1.0);   // Bronze bridge brow crown
  // Tier 3 Twin Split-Cleft Sensor & Antenna Spires (echoing twin bow motif!)
  b.boxSymX(14, 96, -112, 34, 124, 38, MAT.ARMOR_MAIN, 0.94);
  b.boxSymX(18, 120, -96, 28, 134, 12, MAT.TRIM_BRONZE, 0.98);
  b.boxSymX(20, 112, -80, 24, 146, -68, MAT.FRAME_RIB, 0.90);
  b.boxSymX(21, 136, -78, 23, 148, -70, MAT.GLOW_AMBER, 1.0);
  // Central dorsal glowing skylight cleft running down the citadel spine
  b.box(-10, 76, -120, 10, 92, 48, MAT.FRAME_DEEP, 0.72);
  b.box(-4, 88, -114, 4, 93, 44, MAT.GLOW_CYAN, 1.0);

  // ==========================================================================
  // 7. VENTRAL KEEL, BELLY RIBS & RADIATOR TRENCH (Y: -112 .. -34)
  // ==========================================================================
  // Distinct underbelly architecture for dramatic low-angle passes!
  b.steppedTaperZ(-320, 250, 24, (u) => {
    const halfW = Math.round(58 + Math.sin(u * Math.PI) * 52);
    const botY = Math.round(-62 - Math.sin(u * Math.PI) * 26);
    return { x0: -halfW, y0: botY, x1: halfW, y1: -36, mat: MAT.FRAME_DARK, aoBias: 0.76 };
  }, MAT.FRAME_DARK, false);

  // Twin ventral armored keel flanks leaving a deep glowing central underbelly ravine
  b.steppedTaperZ(-290, 220, 20, (u) => {
    const innerX = Math.round(22 + Math.sin(u * Math.PI) * 10);
    const outerX = Math.round(56 + Math.sin(u * Math.PI) * 46);
    const botY = Math.round(-74 - Math.sin(u * Math.PI) * 32);
    return { x0: innerX, y0: botY, x1: outerX, y1: botY + 26, mat: MAT.ARMOR_MID, aoBias: 0.84 };
  }, MAT.ARMOR_MID, true);

  // 14 Monumental Transverse Ventral Rib-Arches bridging the central belly canyon
  for (let z = -270; z <= 200; z += 36) {
    const u = (z + 300) / 550;
    const ribY = Math.round(-68 - Math.sin(u * Math.PI) * 28);
    b.box(-42, ribY, z, 42, ribY + 12, z + 12, MAT.FRAME_RIB, 0.80);
    b.box(-18, ribY - 4, z + 2, 18, ribY + 2, z + 10, MAT.TRIM_DARK_BR, 0.88);
    // Ventral glowing radiator core slits nestled high inside the belly ravine
    b.box(-12, ribY + 18, z + 14, 12, ribY + 23, z + 30, MAT.GLOW_CYAN_LO, 1.0);
  }
  // Ventral twin keel fins descending to Y = -112
  b.boxSymX(28, -112, -160, 42, -78, 80, MAT.ARMOR_MAIN, 0.86);
  b.boxSymX(32, -114, -130, 38, -108, 60, MAT.TRIM_BRONZE, 0.94);

  // ==========================================================================
  // 8. RETREATING STERN COWLING & 7 DEEP RECESSED ENGINE NOZZLES (Z: -560..-320)
  // ==========================================================================
  // Multi-tiered retreating stern armor shrouds stepping inward toward the engines
  b.steppedTaperZ(-510, -330, 20, (u) => {
    const halfW = Math.round(108 + u * 34);
    const topY = Math.round(36 + u * 16);
    const botY = Math.round(-44 - u * 16);
    return { x0: -halfW, y0: botY, x1: halfW, y1: topY, mat: MAT.FRAME_DARK, aoBias: 0.78 };
  }, MAT.FRAME_DARK, false);

  // Upper & flank stern armored cowls with vertical heat-radiator splitter fins
  b.boxSymX(26, 36, -495, 114, 52, -346, MAT.ARMOR_MAIN, 0.92);
  b.boxSymX(98, -32, -490, 134, 38, -346, MAT.ARMOR_MID, 0.88);
  b.box(-48, 44, -480, 48, 62, -346, MAT.ARMOR_LIGHT, 0.94);
  for (let fx = -90; fx <= 90; fx += 30) {
    b.box(fx - 4, 48, -518, fx + 4, 72, -370, MAT.FRAME_RIB, 0.88);
    b.box(fx - 2, 68, -514, fx + 2, 74, -390, MAT.TRIM_BRONZE, 0.96);
  }
  // Stern ventral stabilizers
  b.boxSymX(56, -74, -500, 70, -40, -350, MAT.ARMOR_MID, 0.86);

  // Build all 7 Deep Recessed Voxel Thruster Bells (outer ceramic cowl -> bronze lip -> dark deep cavity -> blazing ENGINE_CORE!)
  for (const th of FLAGSHIP_THRUSTERS) {
    const [cx, cy, cz] = th.pos;
    const r = th.radius;
    const depth = Math.round(r * 1.45);
    const step = r >= 28 ? 4 : r >= 18 ? 3 : 2;
    // Outer retreating ceramic nozzle jacket
    b.steppedRing(cx, cy, cz, 'z', r + 2, r + Math.round(r * 0.36), 6, depth + 16, MAT.ARMOR_MID, { step, radialSteps: 24 });
    // Protruding metallic bronze nozzle lip collar
    b.steppedRing(cx, cy, cz, 'z', r - 1, r + 5, -4, 10, MAT.TRIM_BRONZE, { step, radialSteps: 24 });
    // Deep recessed dark basalt nozzle interior wall
    b.steppedRing(cx, cy, cz, 'z', r - 4, r + 1, 2, depth + 6, MAT.FRAME_DEEP, { step, radialSteps: 24, aoBias: 0.60 });
    // Crossed dark intake stator vanes recessed inside the mouth
    const vr = Math.max(4, Math.round(r * 0.78));
    b.box(cx - vr, cy - 2, cz + Math.round(depth * 0.45), cx + vr, cy + 2, cz + depth, MAT.FRAME_RIB, 0.65);
    b.box(cx - 2, cy - vr, cz + Math.round(depth * 0.45), cx + 2, cy + vr, cz + depth, MAT.FRAME_RIB, 0.65);
    // Incandescent ENGINE_CORE deep inner plasma chamber
    const cr = Math.max(4, Math.round(r * 0.72));
    b.box(cx - cr, cy - cr, cz + depth - 4, cx + cr, cy + cr, cz + depth + 6, MAT.ENGINE_CORE, 1.0);
    // Inner cyan-white concentric ring inside mouth for dramatic depth
    b.steppedRing(cx, cy, cz, 'z', Math.round(r * 0.52), Math.round(r * 0.66), depth - 14, depth - 4, MAT.ENGINE_CORE, { step, radialSteps: 18 });
  }

  return b.build();
}

// ============================================================================
// Flagship Pulse Turret (28 x 20 x 38 voxels) — Exact 1.0-unit SparseVoxelGrid
// Used both on dorsal plinths and as hovering tactical platforms!
// ============================================================================
export function buildPulseTurret() {
  const g = new SparseVoxelGrid(32, 24, 44, -16, -6, -16);

  // Heavy stepped octagonal pedestal / hovering chassis base
  g.fillBox(-11, -5, -11, 11, -1, 11, MAT_ID.FRAME_DARK);
  g.fillBox(-13, -4, -7, 13, -1, 7, MAT_ID.FRAME_DARK);
  g.fillBox(-7, -4, -13, 7, -1, 13, MAT_ID.FRAME_DARK);
  // Hovering thruster ring glow on underside
  g.fillBox(-6, -6, -6, 6, -5, 6, MAT_ID.GLOW_CYAN);
  // Anodized bronze swivel collar
  g.fillBox(-9, -1, -9, 9, 2, 9, MAT_ID.TRIM_BRONZE);

  // Main armored turret housing (twin-cleft silhouette echoing Flagship!)
  g.fillBox(-11, 2, -12, 11, 12, 6, MAT_ID.ARMOR_MAIN);
  g.fillBox(-9, 12, -10, 9, 15, 4, MAT_ID.ARMOR_LIGHT);
  // Central dark recessed spine slit
  g.fillBox(-3, 5, -13, 3, 16, 7, MAT_ID.FRAME_DARK);
  g.fillBox(-1, 11, -8, 1, 14, 5, MAT_ID.GLOW_CYAN);
  // Side armored cheek plates & bronze trunnion caps
  g.fillBoxSymX(11, 4, -8, 14, 11, 4, MAT_ID.ARMOR_MID);
  g.fillBoxSymX(13, 6, -4, 15, 9, 1, MAT_ID.TRIM_BRONZE);

  // Twin parallel stepped accelerator barrels extending forward to Z = +26
  g.fillBoxSymX(3, 5, 5, 9, 11, 23, MAT_ID.FRAME_RIB);
  g.fillBoxSymX(4, 10, 6, 8, 12, 20, MAT_ID.ARMOR_LIGHT);
  g.fillBoxSymX(4, 4, 6, 8, 6, 18, MAT_ID.TRIM_DARK_BR);
  // Glowing amber-cyan pulse energy rail along barrel inner wall
  g.fillBoxSymX(3, 7, 7, 5, 9, 24, MAT_ID.WEAPON_AMBER);
  // Muzzle aperture collars
  g.fillBoxSymX(3, 5, 22, 9, 11, 26, MAT_ID.TRIM_BRONZE);
  g.fillBoxSymX(5, 7, 24, 7, 9, 27, MAT_ID.WEAPON_AMBER);

  return g.buildMesh(-1);
}
