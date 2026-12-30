// Four Monumental Conceptual Voxel Interior Spaces (All at Exact 1.0-Unit Voxel Pitch)
// Zero human crew, zero humanoid robots — pure monumental architectural geometry,
// abstract mechanical assemblies, layered illumination, and unified fleet motif:
//  1) Wide Command Bridge (宽阔的舰桥): ~136W x 136D x 62H voxels
//  2) Power Core Atrium (动力核心中庭): ~256W x 256H x 256D voxels + 4 rotating split rings
//  3) Through-Hangar Bay (贯通式小艇机库): 380L x 112W x 74H voxels (physically nested in Flagship port flank!)
//  4) Energy Loading & Conduit Corridor (能量装填与导能长廊): 360L x 104W x 72H voxels + moving energy slugs & clamps

import { VoxelBoxBuilder } from '../voxel.js';
import { MAT } from '../palette.js';

// World offset aligning the Command Bridge right atop the Flagship's dorsal citadel
// so looking forward through Z=+68 local (world Z=+110, Y=+90..+126) reveals the real
// Flagship twin bow prongs, fanning Vanguards, and approaching Asteroid Field outside!
export const BRIDGE_WORLD_OFFSET = [0, 152, 42];

// Parked shuttle local transforms inside the 380-voxel Hangar Bay (Flagship local coords!)
export const HANGAR_PARKED_SHUTTLES = [
  { pos: [35, -24, 118],  yaw: Math.PI * 0.5 },
  { pos: [35, -24, 58],   yaw: Math.PI * 0.5 },
  { pos: [35, -24, -2],   yaw: Math.PI * 0.5 },
  { pos: [35, -24, -68],  yaw: Math.PI * 0.5 },
  { pos: [35, -24, -128], yaw: Math.PI * 0.5 },
  { pos: [114, -24, -68], yaw: -Math.PI * 0.5 },
  { pos: [114, -24, -128],yaw: -Math.PI * 0.5 },
];

// ============================================================================
// 1. WIDE COMMAND BRIDGE (136W x 136D x 62H: X -68..+68, Y -14..+48, Z -68..+68)
// ============================================================================
export function buildBridge() {
  const b = new VoxelBoxBuilder({ cellSize: 20, computeContactAO: true });

  // Broad multi-level stepped floor deck (quiet dark slate + glowing cyan floor conduits)
  b.box(-68, -16, -68, 68, -10, 68, MAT.FRAME_DARK, 0.80);
  // Central recessed deck avenue leading to front panoramic viewport
  b.box(-26, -11, -64, 26, -9, 64, MAT.FRAME_DEEP, 0.72);
  b.boxSymX(24, -10, -60, 26, -8, 60, MAT.GLOW_CYAN_LO, 1.0);
  b.boxSymX(10, -10, -56, 12, -8, 56, MAT.TRIM_DARK_BR, 0.90);

  // Stepped Lateral Control Deck Terraces (Tier 1: Y=-6, Tier 2: Y=+4, Upper Gallery: Y=+18)
  b.boxSymX(28, -10, -62, 52, -4, 58, MAT.FRAME_RIB, 0.86);
  b.boxSymX(28, -5, -60, 31, -3, 56, MAT.ARMOR_MID, 0.92);
  b.boxSymX(48, -4, -58, 68, 4, 52, MAT.FRAME_DARK, 0.84);
  b.boxSymX(48, 3, -56, 51, 5, 50, MAT.TRIM_BRONZE, 0.96);
  // Upper cantilevered observation galleries along both side walls
  b.boxSymX(52, 18, -58, 68, 22, 46, MAT.ARMOR_MID, 0.88);
  b.boxSymX(51, 21, -56, 54, 24, 44, MAT.TRIM_BRONZE, 0.96);
  b.boxSymX(52, 16, -54, 55, 19, 42, MAT.GLOW_CYAN_LO, 1.0);

  // Aft rear bulkhead wall with recessed grand ceramic-and-bronze command gate
  b.box(-68, -14, -72, 68, 48, -64, MAT.FRAME_DARK, 0.78);
  b.boxSymX(22, -10, -65, 64, 42, -60, MAT.ARMOR_MID, 0.88);
  b.box(-18, -10, -66, 18, 26, -61, MAT.FRAME_DEEP, 0.70);
  b.box(-20, 24, -64, 20, 30, -58, MAT.ARMOR_LIGHT, 0.94);
  b.boxSymX(16, -10, -63, 21, 26, -58, MAT.TRIM_BRONZE, 0.96);
  b.box(-14, 18, -63, 14, 21, -60, MAT.GLOW_CYAN, 1.0);

  // Side armor walls with deep vertical structural alcoves & glowing vertical slits
  b.boxSymX(65, -14, -68, 72, 48, 68, MAT.FRAME_DARK, 0.78);
  for (let z = -54; z <= 48; z += 24) {
    b.boxSymX(60, -10, z, 67, 44, z + 10, MAT.ARMOR_MAIN, 0.90);
    b.boxSymX(62, 6, z + 12, 66, 36, z + 18, MAT.GLOW_CYAN_LO, 1.0);
  }

  // Monumental Overhead Split-Arch Structural Ribs spanning the full 136-voxel hall!
  for (let z = -56; z <= 56; z += 28) {
    b.steppedArch(66, -10, 48, z, z + 8, 6, 20, MAT.FRAME_RIB, MAT.TRIM_BRONZE);
    // Ceramic outer arch cladding on upper shoulder
    b.boxSymX(34, 40, z - 1, 56, 48, z + 9, MAT.ARMOR_MAIN, 0.92);
  }
  // Vaulted ceiling deck with twin longitudinal glowing skylight channels (twin-cleft motif!)
  b.boxSymX(12, 44, -68, 68, 52, 68, MAT.FRAME_DARK, 0.78);
  b.box(-12, 47, -68, 12, 52, 68, MAT.FRAME_DEEP, 0.70);
  b.boxSymX(9, 44, -62, 13, 47, 62, MAT.GLOW_CYAN, 1.0);
  b.boxSymX(36, 43, -58, 40, 46, 54, MAT.GLOW_AMBER, 1.0);

  // Towering Front Panoramic Viewport Frame (Z = +62 .. +70 — WIDE OPEN to live space outside!)
  // Lower viewport coaming apron (Y = -14 .. -2)
  b.box(-68, -14, 60, 68, -2, 70, MAT.ARMOR_MAIN, 0.92);
  b.box(-64, -3, 60, 64, 0, 66, MAT.TRIM_BRONZE, 0.98);
  b.box(-56, -2, 61, 56, 0, 63, MAT.GLOW_AMBER, 1.0);
  // Upper panoramic lintel brow (Y = +38 .. +48)
  b.box(-68, 38, 60, 68, 48, 70, MAT.ARMOR_LIGHT, 0.95);
  b.box(-64, 36, 61, 64, 39, 68, MAT.TRIM_BRONZE, 0.98);
  // Twin slender stepped structural mullions framing the sweeping central window (leaving X -34..+34 completely open!)
  b.boxSymX(34, -2, 62, 40, 40, 68, MAT.FRAME_RIB, 0.88);
  b.boxSymX(35, 0, 61, 37, 38, 63, MAT.TRIM_BRONZE, 0.96);
  b.boxSymX(58, -2, 60, 68, 42, 70, MAT.ARMOR_MAIN, 0.92);

  // ==========================================================================
  // CENTRAL COMMAND HUB (指挥中枢 — stepped octagonal plinth + suspended holo ring!)
  // ==========================================================================
  const hz = 6;
  // Stepped circular/octagonal voxel dais
  b.box(-18, -10, hz - 18, 18, -6, hz + 18, MAT.ARMOR_MID, 0.90);
  b.box(-22, -10, hz - 10, 22, -6, hz + 10, MAT.ARMOR_MID, 0.90);
  b.box(-10, -10, hz - 22, 10, -6, hz + 22, MAT.ARMOR_MID, 0.90);
  b.box(-13, -6, hz - 13, 13, -1, hz + 13, MAT.FRAME_RIB, 0.88);
  b.box(-15, -2, hz - 15, 15, 0, hz + 15, MAT.TRIM_BRONZE, 0.98);
  // Illuminated recessed holo-projector table well (dark basalt basin + crisp cyan emitter slits so floor never washes out!)
  b.box(-12, -2, hz - 12, 12, 2, hz + 12, MAT.FRAME_DEEP, 0.68);
  b.box(-10, 1, hz - 10, 10, 2, hz + 10, MAT.FRAME_DARK, 0.72);
  b.box(-9, 2, hz - 2, 9, 3, hz + 2, MAT.GLOW_CYAN_LO, 1.0);
  b.box(-2, 2, hz - 9, 2, 3, hz + 9, MAT.GLOW_CYAN_LO, 1.0);
  b.box(-4, 2, hz - 4, 4, 3, hz + 4, MAT.GLOW_CYAN, 1.0);
  // 4 Angled abstract voxel podium arms surrounding the hub (no chairs/humans!)
  for (const [ax, az] of [[15, hz + 11], [-15, hz + 11], [15, hz - 11], [-15, hz - 11]]) {
    b.box(ax - 4, -6, az - 4, ax + 4, 2, az + 4, MAT.ARMOR_MAIN, 0.90);
    b.box(ax - 3, 2, az - 3, ax + 3, 4, az + 3, MAT.FRAME_DARK, 0.80);
    b.box(ax - 2, 3, az - 2, ax + 2, 5, az + 2, MAT.GLOW_AMBER, 1.0);
  }
  // Overhead suspended octagonal projection halo hanging down from the ceiling directly above Hub!
  b.steppedRing(0, 34, hz, 'y', 16, 20, 0, 5, MAT.ARMOR_MAIN, { step: 2, radialSteps: 20 });
  b.steppedRing(0, 32, hz, 'y', 15, 17, 0, 3, MAT.TRIM_BRONZE, { step: 2, radialSteps: 20 });
  b.steppedRing(0, 31, hz, 'y', 14, 16, 0, 2, MAT.GLOW_CYAN, { step: 2, radialSteps: 20 });
  // Translucent voxel holo-curtain screens hanging from halo
  b.boxSymX(16, 20, hz - 8, 17, 31, hz + 8, MAT.GLASS_CYAN, 1.0);
  b.box(-8, 22, hz - 17, 8, 31, hz - 16, MAT.GLASS_AMBER, 1.0);
  // 4 structural ceiling suspension struts holding the halo
  b.boxSymX(16, 36, hz - 16, 20, 48, hz - 12, MAT.FRAME_RIB, 0.86);
  b.boxSymX(16, 36, hz + 12, 20, 48, hz + 16, MAT.FRAME_RIB, 0.86);

  // ==========================================================================
  // TIERED SIDE CONSOLE BANKS & FLOATING TRANSLUCENT TACTICAL PANES
  // ==========================================================================
  // Lower tier consoles (X = ±36) + Mid tier consoles (X = ±54) receding down the hall!
  const consoleZs = [-46, -24, -2, 20, 42];
  for (let i = 0; i < consoleZs.length; i++) {
    const cz = consoleZs[i];
    // Tier 1 lower consoles (X = ±34..±44, Y = -4..+4)
    b.boxSymX(33, -4, cz - 7, 43, 2, cz + 7, MAT.ARMOR_MAIN, 0.92);
    b.boxSymX(34, 2, cz - 6, 42, 4, cz + 6, MAT.FRAME_DARK, 0.84);
    b.boxSymX(35, 3, cz - 4, 40, 5, cz + 4, i % 2 === 0 ? MAT.GLOW_CYAN_LO : MAT.GLOW_AMBER, 1.0);
    b.boxSymX(32, 1, cz - 7, 34, 4, cz + 7, MAT.TRIM_BRONZE, 0.96);
    // Suspended translucent voxel tactical display pane floating above each Tier 1 console!
    b.boxSymX(36, 7, cz - 6, 37, 15, cz + 6, i % 2 === 0 ? MAT.GLASS_CYAN : MAT.GLASS_AMBER, 1.0);
    b.boxSymX(36, 15, cz - 6, 38, 16, cz + 6, MAT.GLOW_CYAN, 1.0);

    // Tier 2 elevated flank consoles (X = ±52..±60, Y = +4..+12)
    b.boxSymX(51, 4, cz - 7, 60, 10, cz + 7, MAT.ARMOR_MID, 0.90);
    b.boxSymX(52, 10, cz - 6, 59, 12, cz + 6, i % 2 === 1 ? MAT.GLOW_CYAN_LO : MAT.GLOW_AMBER, 1.0);
    b.boxSymX(50, 9, cz - 7, 52, 12, cz + 7, MAT.TRIM_BRONZE, 0.96);
    // Upper floating translucent display pane
    b.boxSymX(53, 14, cz - 5, 54, 21, cz + 5, MAT.GLASS_CYAN, 1.0);
  }

  return b.build();
}

// ============================================================================
// 2. POWER CORE ATRIUM (260W x 256H x 260D: X,Y,Z in -130..+130)
// Returns static chamber + 4 independently rotating segmented split-cleft rings!
// ============================================================================
export function buildReactorAtrium() {
  const b = new VoxelBoxBuilder({ cellSize: 28, computeContactAO: true });

  // Deep cavernous floor & ceiling containment caps
  b.box(-132, -132, -132, 132, -122, 132, MAT.FRAME_DEEP, 0.70);
  b.box(-132, 122, -132, 132, 132, 132, MAT.FRAME_DEEP, 0.70);
  // Central floor & ceiling plasma core anchoring sockets
  b.steppedRing(0, -124, 0, 'y', 20, 44, 0, 16, MAT.ARMOR_MID, { step: 4, radialSteps: 24 });
  b.steppedRing(0, -110, 0, 'y', 24, 36, 0, 6, MAT.TRIM_BRONZE, { step: 4, radialSteps: 24 });
  b.steppedRing(0, 108, 0, 'y', 20, 44, 0, 16, MAT.ARMOR_MID, { step: 4, radialSteps: 24 });
  b.steppedRing(0, 104, 0, 'y', 24, 36, 0, 6, MAT.TRIM_BRONZE, { step: 4, radialSteps: 24 });

  // Outer Octagonal Monumental Containment Walls (radius ~126, full 256 height!)
  const wallR = 126;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cx = Math.round(Math.cos(a) * wallR);
    const cz = Math.round(Math.sin(a) * wallR);
    b.box(cx - 14, -124, cz - 14, cx + 14, 124, cz + 14, MAT.FRAME_DARK, 0.76);
    const ix = Math.round(Math.cos(a) * (wallR - 14));
    const iz = Math.round(Math.sin(a) * (wallR - 14));
    b.box(ix - 6, -118, iz - 6, ix + 6, 118, iz + 6, MAT.ARMOR_MID, 0.88);
    b.box(ix - 2, -112, iz - 2, ix + 2, 112, iz + 2, MAT.CONDUIT_PULSE, 1.0);
  }
  // Enclosing recessed outer chamber walls
  b.box(-136, -126, -136, -126, 126, 136, MAT.FRAME_DEEP, 0.65);
  b.box(126, -126, -136, 136, 126, 136, MAT.FRAME_DEEP, 0.65);
  b.box(-136, -126, -136, 136, 126, -126, MAT.FRAME_DEEP, 0.65);
  b.box(-136, -126, 126, 136, 126, 136, MAT.FRAME_DEEP, 0.65);

  // 5 STACKED ANNULAR TERRACED PLATFORM LEVELS (Y = -92, -46, 0, +46, +92)
  // Wide 64-voxel open cathedral chasm between platform edge (r=94) and central core (r=28)!
  const deckYs = [-92, -46, 0, 46, 92];
  for (let d = 0; d < deckYs.length; d++) {
    const dy = deckYs[d];
    b.steppedRing(0, dy, 0, 'y', 94, 126, -4, 4, MAT.FRAME_RIB, { step: 6, radialSteps: 36 });
    b.steppedRing(0, dy + 4, 0, 'y', 92, 100, 0, 3, MAT.ARMOR_LIGHT, { step: 4, radialSteps: 36 });
    b.steppedRing(0, dy + 7, 0, 'y', 93, 96, 0, 2, MAT.TRIM_BRONZE, { step: 3, radialSteps: 36 });
    b.steppedRing(0, dy - 6, 0, 'y', 98, 102, 0, 2, d % 2 === 0 ? MAT.GLOW_CYAN_LO : MAT.GLOW_AMBER, { step: 4, radialSteps: 32 });

    // 4 Monumental Radial Buttress Bridges reaching diagonally from outer wall to core cradles!
    const angleOff = (d % 2) * (Math.PI * 0.25);
    for (let k = 0; k < 4; k++) {
      const a = angleOff + k * (Math.PI * 0.5);
      for (let s = 0; s < 6; s++) {
        const r = 118 - s * 14;
        const px = Math.round(Math.cos(a) * r);
        const pz = Math.round(Math.sin(a) * r);
        const sy = dy + (s < 3 ? 0 : (d < 2 ? 4 : -4));
        b.box(px - 6, sy - 4, pz - 6, px + 6, sy + 4, pz + 6, MAT.ARMOR_MAIN, 0.88);
        b.box(px - 4, sy + 4, pz - 4, px + 4, sy + 6, pz + 4, MAT.TRIM_BRONZE, 0.96);
        b.box(px - 2, sy - 6, pz - 2, px + 2, sy - 4, pz + 2, MAT.CONDUIT_PULSE, 1.0);
      }
    }
  }

  // CENTRAL REACTOR CORE (Sculpted Voxel Exoskeleton + Translucent Crystal Shell + Controlled Plasma Heart!)
  b.box(-10, -114, -10, 10, 114, 10, MAT.CONDUIT_PULSE, 1.0);
  b.box(-14, -76, -8, 14, 76, 8, MAT.GLOW_CYAN, 1.0);
  b.box(-8, -76, -14, 8, 76, 14, MAT.GLOW_CYAN, 1.0);
  // Translucent stepped voxel crystal containment jacket around plasma core (same 1.0 voxel pitch!)
  for (let y = -104; y <= 96; y += 20) {
    const bulge = Math.round(Math.cos((y / 110) * Math.PI * 0.5) * 6);
    b.steppedRing(0, y, 0, 'y', 18 + bulge, 22 + bulge, 0, 16, MAT.GLASS_CYAN, { step: 3, radialSteps: 24 });
  }
  // 8 Vertical dark basalt & ceramic exoskeleton ribs clamping the central core
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rx = Math.round(Math.cos(a) * 28);
    const rz = Math.round(Math.sin(a) * 28);
    b.box(rx - 4, -116, rz - 4, rx + 4, 116, rz + 4, MAT.FRAME_DARK, 0.84);
    b.box(rx - 2, -100, rz - 2, rx + 2, 100, rz + 2, MAT.ARMOR_LIGHT, 0.94);
    for (let cy = -80; cy <= 80; cy += 40) {
      b.box(rx - 6, cy - 4, rz - 6, rx + 6, cy + 4, rz + 6, MAT.TRIM_BRONZE, 0.98);
    }
  }

  // 4 SEPARATE COUNTER-ROTATING SPLIT-CLEFT VOXEL CONTAINMENT RINGS!
  const ringConfigs = [
    { y: -62, rIn: 42, rOut: 52, thick: 12, clefts: 3 },
    { y: -20, rIn: 46, rOut: 58, thick: 14, clefts: 4 },
    { y:  22, rIn: 46, rOut: 58, thick: 14, clefts: 4 },
    { y:  64, rIn: 42, rOut: 52, thick: 12, clefts: 3 },
  ];
  const rings = ringConfigs.map((cfg) => {
    const rb = new VoxelBoxBuilder({ cellSize: 16, computeContactAO: true });
    const segArc = (Math.PI * 2) / cfg.clefts;
    for (let s = 0; s < cfg.clefts; s++) {
      // Leave distinct open split-cleft gaps between arc segments (echoing fleet motif!)
      const a0 = s * segArc + 0.14;
      const a1 = (s + 1) * segArc - 0.14;
      rb.steppedRing(0, 0, 0, 'y', cfg.rIn, cfg.rOut, -cfg.thick / 2, cfg.thick / 2, MAT.ARMOR_MAIN, {
        step: 3, radialSteps: 14, angleStart: a0, angleEnd: a1,
      });
      rb.steppedRing(0, 0, 0, 'y', cfg.rOut - 2, cfg.rOut + 2, -3, 3, MAT.TRIM_BRONZE, {
        step: 2, radialSteps: 14, angleStart: a0 + 0.04, angleEnd: a1 - 0.04,
      });
      rb.steppedRing(0, 0, 0, 'y', cfg.rIn - 2, cfg.rIn + 1, -2, 2, MAT.GLOW_CYAN, {
        step: 2, radialSteps: 14, angleStart: a0 + 0.05, angleEnd: a1 - 0.05,
      });
    }
    return { y: cfg.y, mesh: rb.build() };
  });

  return {
    staticMesh: b.build(),
    rings,
  };
}

// ============================================================================
// 3. THROUGH-HANGAR BAY (380L x 112W x 74H voxels — Flagship local coordinates!)
// X: +20..+132, Y: -34..+38, Z: -214..+166
// Side Mouth OPEN to space at X = +132, Z = +24..+156, Y = -28..+30!
// ============================================================================
export function buildHangarBay() {
  const b = new VoxelBoxBuilder({ cellSize: 22, computeContactAO: true });

  // Continuous 380-voxel heavy deck floor (Y = -36..-30) and vaulted ceiling (Y = +32..+38)
  b.box(20, -36, -214, 132, -30, 166, MAT.FRAME_DARK, 0.80);
  b.box(20, 32, -214, 132, 38, 166, MAT.FRAME_DARK, 0.78);
  // Inner longitudinal armor wall (X = +18..+24)
  b.box(18, -32, -214, 24, 34, 166, MAT.FRAME_DEEP, 0.72);
  // Forward end bulkhead wall (Z = +162..+168)
  b.box(20, -32, 162, 132, 34, 168, MAT.ARMOR_MID, 0.86);
  b.box(52, -22, 159, 102, 18, 164, MAT.FRAME_DARK, 0.80);
  b.box(58, 12, 158, 96, 16, 161, MAT.GLOW_CYAN, 1.0);

  // Far Aft Illuminated End Portal (Z = -214 — dramatic bright depth anchor at 380 voxels away!)
  b.box(20, -32, -218, 132, 34, -210, MAT.FRAME_DARK, 0.78);
  b.box(46, -24, -212, 106, 22, -206, MAT.ARMOR_LIGHT, 0.94);
  b.box(54, -20, -211, 98, 16, -205, MAT.GLOW_CYAN_HI, 1.0);
  b.box(50, -22, -206, 102, 18, -203, MAT.GLASS_CYAN, 1.0);

  // Converging Illuminated Floor Taxiway Runway & Amber Guide Strips down all 380 voxels!
  b.box(64, -31, -206, 94, -29, 156, MAT.FRAME_RIB, 0.84);
  for (let z = -200; z <= 148; z += 16) {
    b.box(62, -30, z, 65, -28, z + 9, MAT.GLOW_AMBER, 1.0);
    b.box(93, -30, z, 96, -28, z + 9, MAT.GLOW_AMBER, 1.0);
    // Transverse approach strobe bars across main launch lane
    if (z % 32 === 0) {
      b.box(72, -30, z, 86, -28, z + 3, MAT.GLOW_CYAN_LO, 1.0);
    }
  }
  // Curved/branching amber approach runway leading directly out the open port space mouth (X = +94..+132)!
  for (let x = 96; x <= 128; x += 8) {
    b.box(x, -30, 56, x + 5, -28, 60, MAT.GLOW_AMBER_HI, 1.0);
    b.box(x, -30, 120, x + 5, -28, 124, MAT.GLOW_AMBER_HI, 1.0);
  }

  // RECESSED BERTHING ALCOVES (停泊凹位) along inner wall (6 bays) & aft outer wall (3 bays)
  const alcoveZs = [118, 58, -2, -68, -128, -176];
  for (let i = 0; i < alcoveZs.length; i++) {
    const az = alcoveZs[i];
    // Heavy terraced blast divider piers on inner wall (X: 22..54)
    b.box(22, -30, az - 28, 54, 24, az - 20, MAT.ARMOR_MAIN, 0.90);
    b.box(48, -26, az - 29, 56, 20, az - 19, MAT.TRIM_BRONZE, 0.96);
    // Raised alcove berthing pad & glowing status strip
    b.box(24, -30, az - 16, 48, -27, az + 16, MAT.FRAME_RIB, 0.85);
    b.box(26, -27, az - 14, 46, -26, az - 12, MAT.GLOW_CYAN_LO, 1.0);
    b.box(26, -27, az + 12, 46, -26, az + 14, MAT.GLOW_CYAN_LO, 1.0);
    // Recessed wall light panel deep in alcove
    b.box(23, -8, az - 10, 26, 8, az + 10, MAT.GLOW_AMBER, 1.0);

    // Abstract Geometric Maintenance Boom / Cantilevered Service Gantry (ZERO humanoids!)
    b.box(24, 14, az - 4, 48, 20, az + 4, MAT.FRAME_SLATE, 0.88);
    b.box(42, 6, az - 3, 47, 16, az + 3, MAT.TRIM_BRONZE, 0.96);
    b.box(43, 3, az - 2, 46, 7, az + 2, MAT.GLOW_AMBER, 1.0);

    // Matching aft outer wall alcoves (Z < 0, where exterior hull closes the outer side!)
    if (az < -20) {
      b.box(100, -30, az - 28, 130, 24, az - 20, MAT.ARMOR_MAIN, 0.90);
      b.box(98, -26, az - 29, 105, 20, az - 19, MAT.TRIM_BRONZE, 0.96);
      b.box(102, -30, az - 16, 128, -27, az + 16, MAT.FRAME_RIB, 0.85);
      b.box(126, -8, az - 10, 129, 8, az + 10, MAT.GLOW_CYAN_LO, 1.0);
      b.box(102, 14, az - 4, 128, 20, az + 4, MAT.FRAME_SLATE, 0.88);
    }
  }

  // 7 MONUMENTAL OVERHEAD CROSS-BAY GANTRY BRIDGES (跨舱桥架) spanning X: +22..+132
  for (let z = -182; z <= 142; z += 54) {
    b.box(22, 22, z, 130, 32, z + 10, MAT.ARMOR_MID, 0.88);
    b.box(38, 18, z + 2, 116, 23, z + 8, MAT.FRAME_RIB, 0.82);
    b.box(56, 17, z + 3, 98, 20, z + 7, MAT.TRIM_BRONZE, 0.96);
    // Overhead sodium-amber & cyan floodlight fixtures suspended from gantry underside
    b.box(62, 16, z + 4, 72, 18, z + 6, MAT.GLOW_CYAN_HI, 1.0);
    b.box(82, 16, z + 4, 92, 18, z + 6, MAT.GLOW_AMBER_HI, 1.0);
  }

  // SECONDARY INTERNAL BLAST-ARCH BULKHEAD (第二重舱口 at Z = -34) dividing fore & aft bay zones!
  b.box(20, -30, -40, 56, 32, -26, MAT.ARMOR_MAIN, 0.90);
  b.box(98, -30, -40, 132, 32, -26, MAT.ARMOR_MAIN, 0.90);
  b.box(48, 12, -40, 106, 32, -26, MAT.ARMOR_LIGHT, 0.94);
  b.box(54, -28, -41, 59, 16, -25, MAT.TRIM_BRONZE, 0.98);
  b.box(95, -28, -41, 100, 16, -25, MAT.TRIM_BRONZE, 0.98);
  b.box(56, 10, -41, 98, 14, -25, MAT.GLOW_AMBER, 1.0);

  return b.build();
}

// ============================================================================
// 4. ENERGY LOADING & CONDUIT CORRIDOR (360L x 104W x 72H voxels)
// X: -52..+52, Y: -36..+36, Z: -180..+180
// Returns static hall + animated voxel energy slugs + paired abstract clamping jaws!
// ============================================================================
export function buildConduitCorridor() {
  const b = new VoxelBoxBuilder({ cellSize: 22, computeContactAO: true });

  // Deep cavernous armored floor, ceiling & recessed central energy guide canyon
  b.boxSymX(14, -38, -184, 54, -30, 184, MAT.FRAME_DARK, 0.80);
  b.box(-14, -40, -184, 14, -34, 184, MAT.FRAME_DEEP, 0.68);
  b.boxSymX(14, 30, -184, 54, 38, 184, MAT.FRAME_DARK, 0.78);
  b.box(-14, 34, -184, 14, 40, 184, MAT.FRAME_DEEP, 0.68);
  // Outer structural sidewalls
  b.boxSymX(50, -36, -184, 58, 36, 184, MAT.FRAME_DEEP, 0.72);
  // Rear bulkhead behind camera start
  b.box(-56, -38, -190, 56, 38, -180, MAT.FRAME_DARK, 0.74);

  // Twin upper & lower continuous glowing accelerator guide rails down the entire 360-voxel canyon!
  b.boxSymX(11, -35, -176, 15, -28, 170, MAT.TRIM_BRONZE, 0.94);
  b.boxSymX(8, -34, -176, 11, -31, 170, MAT.CONDUIT_PULSE, 1.0);
  b.boxSymX(11, 28, -176, 15, 35, 170, MAT.TRIM_BRONZE, 0.94);
  b.boxSymX(8, 31, -176, 11, 34, 170, MAT.CONDUIT_PULSE, 1.0);

  // 7 COLOSSAL RECEDING STRUCTURAL ARCH FRAMES (粗大框架跨间 every 52 voxels)
  for (let z = -156; z <= 156; z += 52) {
    // Massive outer frame pillars & chamfered top/bottom bridge collars
    b.steppedArch(50, -32, 34, z - 6, z + 6, 8, 16, MAT.ARMOR_MAIN, MAT.TRIM_BRONZE);
    // Inverted floor-spanning sub-arch tie beams
    b.boxSymX(34, -34, z - 6, 50, -20, z + 6, MAT.FRAME_RIB, 0.84);
    b.box(-34, -36, z - 4, 34, -31, z + 4, MAT.FRAME_RIB, 0.80);
    // Suspended overhead cantilevered conduit pylons jutting out into the central void!
    b.boxSymX(18, 14, z - 4, 36, 26, z + 4, MAT.ARMOR_MID, 0.90);
    b.boxSymX(15, 16, z - 2, 20, 22, z + 2, MAT.GLOW_CYAN, 1.0);
  }

  // TOWERING FLANKING CAPACITOR / LOADING MONOLITHS (高大装填装置) between frames!
  for (let z = -130; z <= 130; z += 52) {
    // Tall heavy basalt-and-ceramic slot towers along both walls (X: ±26..±48, Y: -28..+28)
    b.boxSymX(28, -28, z - 16, 48, 28, z + 16, MAT.FRAME_DARK, 0.80);
    b.boxSymX(26, -24, z - 14, 34, 24, z - 6, MAT.ARMOR_LIGHT, 0.94);
    b.boxSymX(26, -24, z + 6, 34, 24, z + 14, MAT.ARMOR_LIGHT, 0.94);
    // Deep recessed central capacitor slot housing blazing voxel cores!
    b.boxSymX(29, -20, z - 5, 36, 20, z + 5, MAT.CONDUIT_PULSE, 1.0);
    b.boxSymX(26, -20, z - 5, 29, 20, z + 5, MAT.GLASS_CYAN, 1.0);
    // Horizontal stepped bronze capacitor fins dividing each tower vertically
    for (let y = -16; y <= 16; y += 8) {
      b.boxSymX(24, y - 1, z - 12, 36, y + 1, z + 12, MAT.TRIM_BRONZE, 0.96);
    }
    // Lower glowing amber transfer conduit rail linking towers
    b.boxSymX(24, -26, z - 18, 27, -23, z + 18, MAT.GLOW_AMBER, 1.0);
  }

  // FAR-END BROAD GLOWING BREECH CAVITY (尽头更宽阔的发光腔口 at Z = +168..+196!)
  b.box(-56, -38, 174, 56, 38, 196, MAT.FRAME_DEEP, 0.72);
  b.steppedRing(0, 0, 170, 'z', 24, 44, -4, 12, MAT.ARMOR_LIGHT, { step: 4, radialSteps: 24 });
  b.steppedRing(0, 0, 168, 'z', 21, 28, -4, 8, MAT.TRIM_BRONZE, { step: 3, radialSteps: 24 });
  b.steppedRing(0, 0, 176, 'z', 14, 24, 0, 12, MAT.GLASS_CYAN, { step: 3, radialSteps: 20 });
  b.box(-22, -22, 182, 22, 22, 192, MAT.CORE_PLASMA, 1.0);

  // ANIMATED VOXEL ENERGY SLUG / LIGHT BLOCK (能量光块 — solid stepped voxel assembly!)
  const sb = new VoxelBoxBuilder({ cellSize: 8, computeContactAO: false });
  sb.box(-5, -5, -8, 5, 5, 8, MAT.GLOW_CYAN_HI, 1.0);
  sb.box(-6, -6, -6, 6, 6, 6, MAT.GLASS_CYAN, 1.0);
  sb.box(-7, -3, -9, 7, 3, -5, MAT.TRIM_BRONZE, 0.98);
  sb.box(-7, -3, 5, 7, 3, 9, MAT.TRIM_BRONZE, 0.98);
  sb.box(-3, -7, -4, 3, 7, 4, MAT.GLOW_AMBER_HI, 1.0);

  // ANIMATED ABSTRACT GEOMETRIC CLAMPING JAW (抽象机械合分构件 — zero humanoid shape!)
  const buildClamp = (sign) => {
    const cb = new VoxelBoxBuilder({ cellSize: 8, computeContactAO: true });
    // Heavy horizontal hydraulic arm + chamfered bronze induction clamp head
    const xIn = sign > 0 ? 0 : -14;
    const xOut = sign > 0 ? 14 : 0;
    cb.box(xIn, -6, -5, xOut, 6, 5, MAT.ARMOR_MAIN, 0.92);
    cb.box(sign > 0 ? -3 : 0, -9, -4, sign > 0 ? 2 : 3, 9, 4, MAT.TRIM_BRONZE, 0.98);
    cb.box(sign > 0 ? -4 : 1, -5, -2, sign > 0 ? -2 : 4, 5, 2, MAT.GLOW_AMBER, 1.0);
    return cb.build();
  };

  return {
    staticMesh: b.build(),
    slugMesh: sb.build(),
    clampPosX: buildClamp(1),
    clampNegX: buildClamp(-1),
  };
}
