/**
 * Procedural 1.0-unit integer voxel ship builders for 「折翼阵列 / 苍穹棱镜」.
 *
 * Shared Fleet Design Language:
 *   "前探分叉 · 叠片空腔" — Split-Chevron Laminar Plates & Stepped Cavities
 *   - Flagship 「折翼级·苍穹号」: 1080 voxels long (z: -540..540), ~380 wide, ~190 tall
 *   - Close Guard Frigate 「铁羽级」: 184 voxels long (~1/5.87 flagship), chunky armored brawler w/ 6 CIWS
 *   - Vanguard Missile Frigate 「长翎级」: 198 voxels long (~1/5.45 flagship), sleek wide missile wings w/ 32 cells
 *   - Auxiliary Shuttle 「梭影级」: 26 voxels long (~1/41.5 flagship)
 *   - Pulse Turrets (hull & hovering flank pylons), CIWS rotary turrets, Missile projectiles (16x3x3)
 */

import { VoxelVolume } from './voxelEngine.js';
import { MAT } from './materials.js';

function clampInt(x, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(x)));
}

/**
 * Helper to draw a stepped ceramic armor plate with optional recessed dark seam and bronze leading lip.
 */
function steppedPlate(v, x0, x1, y0, y1, z0, z1, mainMat, edgeMat, accentTrim = false) {
  v.fillBox(x0, y0, z0, x1, y1, z1, mainMat);
  if (edgeMat !== mainMat && z1 - z0 >= 8) {
    v.fillBox(x0, y1, z0, x1, y1, z0 + 2, edgeMat);
  }
  if (accentTrim) {
    v.fillBox(x1, y0, z0, x1, y1, z1, MAT.TRIM_BRONZE);
  }
}

/**
 * Build the 1080-voxel-long Flagship 「折翼级·苍穹号」 (Aetherion Sovereign).
 * Forward direction = +Z (bow at +540, stern at -540).
 * Uses mirrorX=true for fast construction & exact symmetry; the real carved
 * through-hangar recess lives inside the starboard & port sponsons at z: -150..+200!
 */
export function buildFlagship() {
  const v = new VoxelVolume({ mirrorX: true });

  // 1) CORE BASALT STRUCTURAL SPINE (full length internal trench backbone, z: -460..+420)
  // Solid fill avoids emitting hidden interior cavity faces!
  v.fillBox(0, -34, -460, 48, 34, 420, MAT.FRAME_BASALT);
  for (let z = -420; z <= 390; z += 48) {
    v.fillBox(0, -36, z, 52, 36, z + 3, MAT.FRAME_BASALT);
    // Illuminated cyan power spine vein along structural canyon walls
    if (z > -380 && z < 340) {
      v.fillBox(48, 12, z + 8, 50, 14, z + 38, MAT.EMIT_CYAN);
      v.fillBox(48, -14, z + 8, 50, -12, z + 38, MAT.EMIT_CYAN);
    }
  }

  // 2) TWIN FORWARD SPLIT-CHEVRON BOW PRONGS (z: +190..+540) — iconic flagship silhouette!
  // Stepping outward slightly as they extend rearward, leaving a monumental central canyon for the main beam cannon!
  for (let i = 0; i < 22; i++) {
    const t = i / 21; // 0 = rear base (+190), 1 = razor tip (+540)
    const z0 = clampInt(190 + t * 334, 190, 524);
    const z1 = clampInt(z0 + 22, 200, 539);

    // Inner canyon opens slightly from 24 to 38 mid-prong, then tapers sharply near tip
    const innerX = clampInt(26 + Math.sin(t * Math.PI * 0.85) * 14 - t * 6, 20, 42);
    const outerX = clampInt(118 - t * 76 + (t < 0.35 ? 10 : 0), 38, 128);
    const yTop = clampInt(40 - t * 28, 10, 42);
    const yBot = clampInt(-38 + t * 26, -40, -10);

    // Upper armor blade (stepped ceramic slab)
    const upperMat = (i % 4 === 0) ? MAT.HULL_PANEL_ALT : (i % 3 === 0 ? MAT.HULL_MID : MAT.HULL_LIGHT);
    v.fillBox(innerX, 10, z0, outerX, yTop, z1, upperMat);
    // Lower armor blade
    v.fillBox(innerX, yBot, z0, outerX, -10, z1, MAT.HULL_MID);
    // Deep recessed obsidian slit between upper & lower blades!
    v.fillBox(innerX + 2, -9, z0, outerX - 10, 9, z1, MAT.FRAME_BASALT);
    // Glowing cyan capacitor veins deep inside the horizontal bow cleft
    if (i % 2 === 0 && i < 19) {
      v.fillBox(innerX + 1, -2, z0 + 2, innerX + 3, 2, z1 - 2, i > 14 ? MAT.EMIT_CYAN_BRIGHT : MAT.EMIT_CYAN);
    }
    // Weathered bronze trim running down the inner canyon lip & outer bevel
    v.fillBox(innerX, yTop - 2, z0, innerX + 2, yTop, z1, MAT.TRIM_BRONZE);
    v.fillBox(innerX, yBot, z0, innerX + 2, yBot + 2, z1, MAT.TRIM_BRONZE);
    if (i % 3 === 1) {
      v.fillBox(outerX - 2, 12, z0, outerX, yTop - 1, z1, MAT.HULL_ACCENT);
    }
    // Vertical cross-ribs framing outer bow canyon depth
    if (i % 2 === 0) {
      v.fillBox(outerX - 7, -9, z0 + 6, outerX - 5, 9, z0 + 10, MAT.FRAME_STEEL);
    }
    // Razor stepped prow tip blade cap
    if (i === 21) {
      v.fillBox(innerX + 2, -6, 530, innerX + 14, 6, 540, MAT.TRIM_GOLD);
      v.fillBox(innerX + 4, -2, 536, innerX + 10, 2, 540, MAT.EMIT_CYAN_BRIGHT);
    }
  }

  // Secondary lower forward cheek fins (under-prong layered motif)
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const z0 = clampInt(200 + t * 210, 200, 415);
    const z1 = z0 + 28;
    const xIn = clampInt(36 + t * 8, 36, 50);
    const xOut = clampInt(84 - t * 28, 52, 90);
    const yb = clampInt(-64 + t * 34, -64, -26);
    v.fillBox(xIn, yb, z0, xOut, yb + 12, z1, MAT.HULL_DARK);
    v.fillBox(xOut - 2, yb + 2, z0, xOut, yb + 10, z1, MAT.TRIM_BRONZE);
  }

  // 3) COLOSSAL SPINE BEAM MAIN CANNON (recessed deep in the bow canyon, z: +140..+492)
  // Heavy gunmetal cradle + stepped ceramic jackets + segmented accelerator rings + glowing cyan throat!
  v.fillBox(0, -18, 120, 21, 18, 460, MAT.FRAME_BASALT);
  v.fillBox(0, -14, 150, 17, 14, 482, MAT.FRAME_STEEL);
  // Carve hollow central bore down the barrel (+Z facing glowing emitter maw!)
  v.fillBox(0, -7, 220, 7, 7, 492, MAT.AIR);
  // Deep luminous plasma emitter core inside barrel
  v.fillBox(0, -5, 225, 4, 5, 248, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(0, -3, 248, 3, 3, 476, MAT.EMIT_CYAN);
  // Stepped accelerator focus collar rings along the cannon length (dramatic silhouette!)
  for (let z = 190; z <= 474; z += 36) {
    const collarR = z > 430 ? 22 : (z > 320 ? 19 : 21);
    v.fillBox(0, -collarR, z, collarR, collarR, z + 10, MAT.HULL_DARK);
    v.fillBox(0, -collarR, z + 2, collarR + 1, collarR, z + 7, z > 430 ? MAT.TRIM_GOLD : MAT.TRIM_BRONZE);
    // Keep inner firing bore hollow
    v.fillBox(0, -7, z, 7, 7, z + 10, MAT.AIR);
    // Luminous charging slot pips between coils
    if (z < 460) {
      v.fillBox(collarR - 1, -14, z + 14, collarR + 1, -10, z + 30, MAT.EMIT_CYAN);
      v.fillBox(collarR - 1, 10, z + 14, collarR + 1, 14, z + 30, MAT.EMIT_CYAN);
      v.fillBox(0, collarR - 1, z + 14, 12, collarR + 1, z + 30, MAT.EMIT_CYAN_BRIGHT);
    }
  }
  // Massive muzzle fork prongs framing the beam aperture
  v.fillBox(10, -20, 476, 22, 20, 496, MAT.HULL_MID);
  v.fillBox(10, -20, 490, 22, 20, 498, MAT.TRIM_GOLD);
  v.fillBox(0, 12, 478, 12, 22, 494, MAT.HULL_MID);
  v.fillBox(0, -22, 478, 12, -12, 494, MAT.HULL_MID);

  // 4) BROAD MID-HULL QUIET CERAMIC ARMOR TERRACES (z: -270..+215)
  // Upper dorsal carapace plates (leaving deep central recessed trench at x=0..18 for scale!)
  const midSlabs = [
    { z0: 95,  z1: 215, x0: 18, x1: 112, y0: 26, y1: 48, mat: MAT.HULL_LIGHT, trim: true },
    { z0: -45, z1: 92,  x0: 20, x1: 124, y0: 28, y1: 54, mat: MAT.HULL_PANEL_ALT, trim: false },
    { z0: -185,z1: -48, x0: 18, x1: 132, y0: 28, y1: 58, mat: MAT.HULL_LIGHT, trim: true },
    { z0: -305,z1: -188,x0: 14, x1: 122, y0: 26, y1: 54, mat: MAT.HULL_MID, trim: true },
  ];
  for (const s of midSlabs) {
    v.fillBox(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, s.mat);
    // Subtle dark armor recess bands between slabs
    v.fillBox(s.x0 + 4, s.y1 - 1, s.z0 + 18, s.x1 - 10, s.y1, s.z0 + 22, MAT.HULL_DARK);
    v.fillBox(s.x0 + 4, s.y1 - 1, s.z1 - 22, s.x1 - 10, s.y1, s.z1 - 18, MAT.HULL_DARK);
    // Outer stepped flank bevel & accent stripe
    v.fillBox(s.x1 - 6, s.y1 - 5, s.z0 + 4, s.x1, s.y1, s.z1 - 4, MAT.HULL_ACCENT);
    if (s.trim) {
      v.fillBox(s.x0, s.y1 - 2, s.z0, s.x0 + 2, s.y1, s.z1, MAT.TRIM_BRONZE);
    }
    // Cross-deck bridges spanning the central trench
    for (let z = s.z0 + 20; z < s.z1 - 15; z += 44) {
      v.fillBox(0, s.y0 + 2, z, s.x0, s.y0 + 8, z + 8, MAT.FRAME_STEEL);
      v.fillBox(0, s.y0 + 5, z + 1, s.x0 - 2, s.y0 + 6, z + 2, MAT.EMIT_CYAN);
    }
  }
  // Recessed dorsal trench spine cap (dark structure & glowing dorsal rail)
  v.fillBox(0, 22, -290, 22, 26, 200, MAT.FRAME_BASALT);
  v.fillBox(0, 26, -260, 4, 28, 170, MAT.EMIT_CYAN);

  // 5) COMMAND CITADEL CREST (housing the panoramic bridge viewing slit facing +Z! z: +55..+210, y: +44..+102)
  v.fillBox(0, 44, -95, 58, 66, 175, MAT.HULL_MID);
  v.fillBox(0, 62, -70, 46, 86, 152, MAT.HULL_LIGHT);
  // Swept bridge forward deck visor — dark glazed panoramic slit glowing softly cyan/amber!
  v.fillBox(0, 68, 149, 40, 77, 154, MAT.FRAME_BASALT);
  v.fillBox(0, 70, 152, 36, 75, 155, MAT.GLASS_TINT);
  v.fillBox(0, 71, 151, 32, 72, 153, MAT.EMIT_CYAN);
  v.fillBox(0, 77, 148, 42, 79, 155, MAT.TRIM_GOLD);
  // Twin swept split-chevron dorsal spires rising cleanly over the citadel!
  for (let i = 0; i < 8; i++) {
    const z0 = -85 + i * 24;
    const h = clampInt(102 - Math.abs(i - 2.5) * 6, 78, 102);
    v.fillBox(14, 82, z0, 26, h, z0 + 18, i % 2 === 0 ? MAT.HULL_LIGHT : MAT.HULL_MID);
    v.fillBox(22, 82, z0, 26, h, z0 + 4, MAT.TRIM_BRONZE);
    v.fillBox(14, h - 2, z0 + 4, 17, h, z0 + 14, MAT.EMIT_CYAN);
  }
  // Rear dorsal antenna masts (voxel stepped pillars)
  v.fillBox(12, 84, -84, 16, 118, -80, MAT.FRAME_STEEL);
  v.fillBox(13, 116, -83, 15, 120, -81, MAT.EMIT_AMBER);
  v.fillBox(28, 72, -110, 32, 102, -106, MAT.FRAME_STEEL);
  v.fillBox(29, 100, -109, 31, 104, -107, MAT.EMIT_CYAN);

  // 6) VENTRAL KEEL SPINE, RIBS & COOLING FINS (y: -86..-26 — rewarding underbelly flybys!)
  v.fillBox(0, -56, -340, 88, -28, 220, MAT.HULL_DARK);
  v.fillBox(0, -76, -240, 28, -54, 180, MAT.FRAME_BASALT);
  for (let z = -230; z <= 170; z += 26) {
    v.fillBox(0, -84, z, 36, -54, z + 6, MAT.HULL_MID);
    v.fillBox(34, -82, z, 38, -54, z + 6, MAT.TRIM_BRONZE);
    // Ventral glowing radiator slit between keel ribs
    if (z < 140) {
      v.fillBox(18, -68, z + 10, 22, -62, z + 22, MAT.EMIT_AMBER);
    }
  }
  // Flared under-hull cooling plates flanking keel
  for (let z = -280; z <= 160; z += 42) {
    v.fillBox(42, -52, z, 118, -36, z + 30, MAT.HULL_MID);
    v.fillBox(60, -48, z + 8, 96, -42, z + 22, MAT.FRAME_BASALT);
    v.fillBox(114, -50, z, 120, -38, z + 30, MAT.TRIM_BRONZE);
  }

  // 7) OUTBOARD SPLIT-CHEVRON WING SPONSONS & REAL CARVED THROUGH-HANGAR BAYS!
  // Span: x = 90..190, z = -260..+205.
  // Inside x = 92..186, y = -22..+30, z = -150..+200 is a HUGE CARVED OPEN HANGAR CORRIDOR (350 voxels ≈ 1/3 length!)
  // Top armor deck over the hangar bay
  v.fillBox(96, 30, -250, 188, 42, 200, MAT.HULL_LIGHT);
  v.fillBox(132, 42, -220, 182, 48, 175, MAT.HULL_PANEL_ALT);
  v.fillBox(182, 30, -240, 190, 42, 190, MAT.TRIM_BRONZE);
  // Bottom armor deck below the hangar bay
  v.fillBox(96, -34, -250, 188, -22, 200, MAT.HULL_MID);
  v.fillBox(182, -34, -240, 190, -22, 190, MAT.TRIM_BRONZE);
  // Swept forward wing prow armor ahead of the hangar bay mouth (+Z) — detailed stepped ribs & thin bronze edge!
  for (let i = 0; i < 6; i++) {
    const z0 = 200 + i * 16;
    const xOut = 186 - i * 12;
    v.fillBox(116, -24, z0, xOut, 32, z0 + 18, i % 2 === 0 ? MAT.HULL_MID : MAT.HULL_DARK);
    // Dark recessed louver band dividing upper & lower prow blade
    v.fillBox(xOut - 5, -6, z0 + 2, xOut, 8, z0 + 14, MAT.FRAME_BASALT);
    v.fillBox(xOut - 1, -2, z0 + 4, xOut + 1, 2, z0 + 12, MAT.EMIT_CYAN);
    // Crisp 2-voxel bronze trim rails along top & bottom edges (never whole solid flank!)
    v.fillBox(xOut - 2, 28, z0, xOut, 32, z0 + 18, MAT.TRIM_BRONZE);
    v.fillBox(xOut - 2, -24, z0, xOut, -20, z0 + 18, MAT.TRIM_BRONZE);
  }
  // Rear bulkhead enclosing outboard wing nacelle transitioning to thruster pods (detailed louver flank!)
  v.fillBox(96, -30, -262, 188, 38, -150, MAT.HULL_DARK);
  for (let z = -250; z <= -166; z += 26) {
    v.fillBox(182, -22, z, 189, 28, z + 14, MAT.HULL_MID);
    v.fillBox(185, -14, z + 16, 188, 20, z + 22, MAT.FRAME_BASALT);
    v.fillBox(186, -4, z + 17, 189, 4, z + 21, MAT.EMIT_CYAN);
  }
  // Outer hangar framing ribs (leaving HUGE open side & front launch portals for shuttles & camera fly-in!)
  for (let z = -140; z <= 190; z += 55) {
    v.fillBox(180, -24, z, 190, 32, z + 10, MAT.FRAME_STEEL);
    v.fillBox(186, -22, z + 2, 190, 30, z + 4, MAT.EMIT_AMBER);
  }
  // Inner solid spine bulkhead wall closing inner face of hangar bay
  v.fillBox(88, -26, -155, 96, 34, 200, MAT.FRAME_BASALT);
  // Outer sleek wing chevron blades flaring wide at top and bottom of hangar lip
  v.fillBox(186, 32, -160, 204, 40, 140, MAT.HULL_ACCENT);
  v.fillBox(186, -32, -160, 202, -24, 120, MAT.HULL_ACCENT);
  // Amber docking beacon lights flanking the hangar mouth
  v.fillBox(186, 26, 192, 192, 32, 202, MAT.EMIT_AMBER_HOT);
  v.fillBox(186, -26, 192, 192, -20, 202, MAT.EMIT_AMBER_HOT);

  // Inner bridge ribs linking mid-hull spine to wing sponsons (leaving deep vertical air gaps!)
  for (let z = -220; z <= 160; z += 64) {
    v.fillBox(48, 18, z, 96, 30, z + 16, MAT.FRAME_STEEL);
    v.fillBox(48, -28, z, 96, -18, z + 16, MAT.FRAME_STEEL);
  }

  // 8) STEPPED STERN COWLINGS & 10 MASSIVE RECESSED THRUSTER BELLS (z: -540..-245)
  // Upper/lower rear stepped armor mantle (thruster throats carved cleanly below!)
  v.fillBox(0, -48, -445, 134, 52, -270, MAT.HULL_DARK);
  v.fillBox(0, -40, -508, 108, 44, -440, MAT.HULL_MID);
  v.fillBox(0, 48, -445, 130, 56, -300, MAT.HULL_LIGHT);
  v.fillBox(0, -54, -445, 130, -46, -300, MAT.HULL_MID);
  // Stepped stern rear fins (distinct silhouette from behind — thin bronze leading edge + dark ribs!)
  v.fillBox(82, 48, -515, 106, 76, -360, MAT.HULL_LIGHT);
  v.fillBox(104, 52, -515, 107, 74, -445, MAT.TRIM_BRONZE);
  v.fillBox(88, 56, -490, 106, 60, -370, MAT.FRAME_BASALT);
  v.fillBox(82, -74, -515, 106, -46, -360, MAT.HULL_MID);
  v.fillBox(104, -72, -515, 107, -50, -445, MAT.TRIM_BRONZE);
  // Outboard stern thruster nacelle — stepped armor plates + deep dark louver ribs + cyan cooling strips!
  v.fillBox(126, -32, -490, 178, 36, -240, MAT.HULL_MID);
  v.fillBox(134, -36, -470, 172, 40, -265, MAT.HULL_DARK);
  for (let z = -470; z <= -270; z += 34) {
    v.fillBox(176, -28, z, 180, 32, z + 18, MAT.HULL_LIGHT);
    v.fillBox(178, -22, z + 2, 181, 26, z + 5, MAT.TRIM_BRONZE);
    v.fillBox(177, -14, z + 20, 179, 18, z + 30, MAT.FRAME_BASALT);
    v.fillBox(178, -4, z + 22, 180, 4, z + 28, MAT.EMIT_CYAN);
  }
  v.fillBox(175, 28, -478, 180, 32, -258, MAT.HULL_ACCENT);
  v.fillBox(175, -28, -478, 180, -24, -258, MAT.HULL_ACCENT);
  v.fillBox(179, 32, -482, 181, 35, -260, MAT.TRIM_BRONZE);
  v.fillBox(179, -31, -482, 181, -28, -260, MAT.TRIM_BRONZE);

  // Build reusable stepped voxel engine bell helper (facing -Z)
  const addThrusterBell = (cx, cy, zRim, rx, ry, depth, coreMat) => {
    // Outer cowling lip
    v.fillBox(cx - rx - 4, cy - ry - 4, zRim, cx + rx + 4, cy + ry + 4, zRim + depth, MAT.FRAME_BASALT);
    // Stepped outer ceramic bezel
    v.fillBox(cx - rx - 2, cy - ry - 2, zRim - 4, cx + rx + 2, cy + ry + 2, zRim + 8, MAT.THRUSTER_NOZZLE);
    v.fillBox(cx - rx - 4, cy - ry - 4, zRim + 6, cx + rx + 4, cy + ry + 4, zRim + 10, MAT.TRIM_BRONZE);
    // Carve deep stepped dark throat cavity
    v.fillBox(cx - rx + 1, cy - ry + 1, zRim - 6, cx + rx - 1, cy + ry - 1, zRim + 12, MAT.AIR);
    v.fillBox(cx - rx + 3, cy - ry + 3, zRim + 12, cx + rx - 3, cy + ry - 3, zRim + depth - 6, MAT.AIR);
    // Glowing inner plasma core plate deep inside throat!
    v.fillBox(cx - rx + 4, cy - ry + 4, zRim + depth - 8, cx + rx - 4, cy + ry - 4, zRim + depth - 4, coreMat);
    // Dark structural crossbars over throat for crisp voxel texture up close
    v.fillBox(cx - rx + 2, cy - 1, zRim + 14, cx + rx - 2, cy + 1, zRim + 16, MAT.THRUSTER_NOZZLE);
    v.fillBox(cx - 1, cy - ry + 2, zRim + 14, cx + 1, cy + ry - 2, zRim + 16, MAT.THRUSTER_NOZZLE);
  };

  // Since mirrorX=true, each entry at cx > 0 automatically creates both port & starboard thruster bells!
  // 2 Colossal primary core bells
  addThrusterBell(42, 0, -536, 26, 24, 48, MAT.EMIT_CYAN_BRIGHT);
  // 4 Secondary upper/lower mid bells
  addThrusterBell(86, 24, -504, 15, 13, 38, MAT.EMIT_CYAN);
  addThrusterBell(86, -24, -504, 15, 13, 38, MAT.EMIT_CYAN);
  // 4 Outboard wing-pod thruster nacelles
  addThrusterBell(152, 16, -496, 16, 12, 42, MAT.EMIT_CYAN_BRIGHT);
  addThrusterBell(152, -16, -496, 16, 12, 42, MAT.EMIT_CYAN);

  // Build thruster FX descriptor list (both port & starboard)
  const thrusters = [];
  const baseThrusters = [
    [42, 0, -536, 25],
    [86, 24, -504, 14],
    [86, -24, -504, 14],
    [152, 16, -496, 15],
    [152, -16, -496, 15],
  ];
  for (const [x, y, z, r] of baseThrusters) {
    thrusters.push({ pos: [x, y, z], radius: r });
    thrusters.push({ pos: [-x, y, z], radius: r });
  }

  // 12 Pulse Turret mount points (8 hull + 4 floating flank pylons!)
  const turretMounts = [
    // Dorsal forward shoulder mounts
    { pos: [66, 51, 168], hover: false },
    { pos: [-66, 51, 168], hover: false },
    // Dorsal mid carapace mounts
    { pos: [88, 56, 40], hover: false },
    { pos: [-88, 56, 40], hover: false },
    // Dorsal aft mounts
    { pos: [92, 60, -125], hover: false },
    { pos: [-92, 60, -125], hover: false },
    // Ventral mounts
    { pos: [78, -56, 55], hover: false },
    { pos: [-78, -56, 55], hover: false },
    // 4 DRAMATIC HOVERING ESCORT PULSE PYLONS floating clearly off the hull!
    { pos: [158, 72, 235], hover: true },
    { pos: [-158, 72, 235], hover: true },
    { pos: [232, 34, -40], hover: true },
    { pos: [-232, 34, -40], hover: true },
  ];

  const mesh = v.mesh({ ao: true });
  return {
    mesh,
    thrusters,
    turretMounts,
    beamMuzzle: [0, 0, 494],
    hangarBounds: { xMin: 96, xMax: 184, yMin: -22, yMax: 30, zMin: -150, zMax: 200 },
    length: 1080,
    width: 400,
    height: 196,
  };
}

/**
 * Build Floating / Deck Pulse Turret (~26 voxels long) — returns { baseMesh, barrelMesh }.
 */
export function buildPulseTurret(hoverVariant = false) {
  const vb = new VoxelVolume({ mirrorX: true });
  if (hoverVariant) {
    // Sleek floating chevron pylon chassis
    vb.fillBox(0, -6, -12, 8, 6, 12, MAT.HULL_MID);
    vb.fillBox(6, -10, -8, 12, 8, 8, MAT.HULL_LIGHT);
    vb.fillBox(0, -12, -5, 5, -6, 5, MAT.EMIT_CYAN_BRIGHT); // Hover repulsor crystal
    vb.fillBox(10, -2, -10, 12, 2, 10, MAT.TRIM_BRONZE);
  } else {
    vb.fillBox(0, 0, -11, 11, 7, 11, MAT.FRAME_BASALT);
    vb.fillBox(0, 7, -8, 9, 10, 8, MAT.TRIM_BRONZE);
  }

  const vg = new VoxelVolume({ mirrorX: true });
  // Rotating twin-barrel turret housing
  vg.fillBox(0, 0, -12, 10, 9, 10, MAT.HULL_LIGHT);
  vg.fillBox(7, 2, -10, 11, 8, 8, MAT.HULL_ACCENT);
  vg.fillBox(0, 8, -9, 8, 10, 6, MAT.TRIM_BRONZE);
  // Twin extended voxel barrels (+Z forward)
  vg.fillBox(3, 2, 10, 7, 6, 26, MAT.FRAME_STEEL);
  vg.fillBox(4, 3, 22, 6, 5, 27, MAT.TRIM_GOLD);
  vg.fillBox(4, 4, 26, 6, 4, 28, MAT.EMIT_CYAN_BRIGHT);
  // Glowing charging slot along barrels
  vg.fillBox(7, 4, 12, 7, 5, 22, MAT.EMIT_CYAN);
  // Rear heat radiator fin
  vg.fillBox(0, 2, -15, 6, 7, -12, MAT.FRAME_BASALT);
  vg.fillBox(2, 4, -15, 5, 5, -14, MAT.EMIT_AMBER);

  return {
    baseMesh: vb.mesh({ ao: true }),
    barrelMesh: vg.mesh({ ao: true }),
    muzzleOffset: [0, 4, 28],
  };
}

/**
 * Build Close Guard Frigate 「铁羽级」 (Aegis Bastion Frigate) — 184 voxels long (1/5.87 flagship!).
 * Compact, thick, muscular armored silhouette with twin short ram mandibles & 6 CIWS pads.
 */
export function buildGuardFrigate() {
  const v = new VoxelVolume({ mirrorX: true });

  // Central basalt armored core (z: -86..+72)
  v.fillShellBox(0, -18, -82, 26, 18, 66, MAT.FRAME_BASALT, 2);
  // Chunky interlocking ceramic dorsal & cheek plates
  v.fillBox(0, 10, -56, 30, 22, 52, MAT.HULL_LIGHT);
  v.fillBox(0, -22, -52, 28, -10, 48, MAT.HULL_MID);
  // Twin stubby split forward ram-mandibles (z: +36..+92)
  for (let i = 0; i < 6; i++) {
    const z0 = 36 + i * 9;
    const xIn = 8 + (i < 2 ? 2 : 0);
    const xOut = 32 - i * 3;
    const yh = 16 - i * 1.5;
    v.fillBox(xIn, -yh, z0, xOut, yh, z0 + 10, i % 2 === 0 ? MAT.HULL_LIGHT : MAT.HULL_PANEL_ALT);
    v.fillBox(xIn, -6, z0, xOut - 4, 6, z0 + 10, MAT.FRAME_BASALT);
    v.fillBox(xIn, yh - 2, z0, xIn + 2, yh, z0 + 10, MAT.TRIM_BRONZE);
    if (i === 5) {
      v.fillBox(xIn, -4, z0 + 6, xOut, 4, z0 + 12, MAT.TRIM_GOLD);
    }
  }
  // Recessed forward command visor slot
  v.fillBox(0, 14, 52, 16, 18, 56, MAT.FRAME_BASALT);
  v.fillBox(0, 15, 55, 13, 17, 57, MAT.EMIT_CYAN);
  // Broad heavy armored side wing-shields (layered dark ribs + thin bronze rails — ZERO giant flat beige blocks!)
  v.fillBox(26, -16, -54, 48, 16, 22, MAT.HULL_MID);
  v.fillBox(34, -20, -40, 46, 20, 12, MAT.HULL_LIGHT);
  // Crisp thin leading bronze armor trim rails
  v.fillBox(44, 14, -44, 49, 16, 16, MAT.TRIM_BRONZE);
  v.fillBox(44, -16, -44, 49, -14, 16, MAT.TRIM_BRONZE);
  v.fillBox(45, -14, 14, 49, 14, 17, MAT.TRIM_BRONZE);
  // Dark recessed central cooling groove & louvers
  v.fillBox(46, -6, -38, 49, 6, 10, MAT.FRAME_BASALT);
  v.fillBox(30, -4, -36, 46, 4, 10, MAT.HULL_ACCENT);
  for (let lz = -34; lz <= 4; lz += 12) {
    v.fillBox(47, -11, lz, 49, 11, lz + 3, MAT.FRAME_STEEL);
  }
  // Exposed glowing cyan lateral armor groove
  v.fillBox(47, -2, -26, 50, 2, 4, MAT.EMIT_CYAN);
  // Dorsal fin ridge & rear armor cowling
  v.fillBox(0, 22, -46, 12, 30, 10, MAT.HULL_DARK);
  v.fillBox(9, 24, -32, 12, 30, 6, MAT.TRIM_BRONZE);
  v.fillBox(0, -18, -88, 34, 20, -56, MAT.HULL_DARK);
  // 3 Heavy deep-set stern thruster bells
  const bell = (cx, cy, zRim, rx, ry, core) => {
    v.fillBox(cx - rx - 2, cy - ry - 2, zRim, cx + rx + 2, cy + ry + 2, zRim + 16, MAT.THRUSTER_NOZZLE);
    v.fillBox(cx - rx + 1, cy - ry + 1, zRim - 1, cx + rx - 1, cy + ry - 1, zRim + 12, MAT.AIR);
    v.fillBox(cx - rx + 2, cy - ry + 2, zRim + 10, cx + rx - 2, cy + ry - 2, zRim + 14, core);
  };
  bell(0, 0, -90, 9, 9, MAT.EMIT_CYAN_BRIGHT);
  bell(20, 0, -86, 7, 10, MAT.EMIT_CYAN);

  // Raised CIWS turret mount plinths
  const ciwsOffsets = [
    [18, 23, 28], [-18, 23, 28],
    [38, 21, -10], [-38, 21, -10],
    [18, -23, 18], [-18, -23, 18],
  ];
  for (const [x, y, z] of ciwsOffsets) {
    if (x >= 0) {
      const yy = y > 0 ? y - 2 : y + 1;
      v.fillBox(x - 4, yy, z - 4, x + 4, yy + 2, z + 4, MAT.FRAME_STEEL);
    }
  }

  return {
    mesh: v.mesh({ ao: true }),
    ciwsOffsets,
    thrusters: [
      { pos: [0, 0, -91], radius: 9 },
      { pos: [20, 0, -87], radius: 8 },
      { pos: [-20, 0, -87], radius: 8 },
    ],
    length: 184,
    width: 98,
    height: 52,
  };
}

/**
 * Build CIWS Rapid-Fire Rotary Turret (~12 voxels long) for Guard Frigates.
 */
export function buildCIWSTurret() {
  const v = new VoxelVolume({ mirrorX: true });
  v.fillBox(0, 0, -5, 4, 5, 5, MAT.HULL_DARK);
  v.fillBox(0, 4, -4, 3, 6, 3, MAT.TRIM_BRONZE);
  // Protruding twin rapid barrels
  v.fillBox(1, 2, 5, 3, 4, 13, MAT.FRAME_STEEL);
  v.fillBox(2, 3, 12, 3, 4, 14, MAT.EMIT_AMBER_HOT);
  return v.mesh({ ao: true });
}

/**
 * Build Vanguard Missile Frigate 「长翎级」 (Lance Striker Frigate) — 198 voxels long (1/5.45 flagship!).
 * Sleek elongated forward booms + wide swept missile pod wings packed with amber-tipped missile cells!
 */
export function buildVanguardFrigate() {
  const v = new VoxelVolume({ mirrorX: true });

  // Slender elongated fuselage core (z: -94..+74)
  v.fillShellBox(0, -10, -88, 16, 12, 58, MAT.FRAME_BASALT, 2);
  v.fillBox(0, 4, -74, 18, 14, 54, MAT.HULL_LIGHT);
  v.fillBox(0, -12, -68, 16, -4, 48, MAT.HULL_MID);
  // Twin long graceful forward laminar booms (z: +30..+102!)
  for (let i = 0; i < 8; i++) {
    const z0 = 30 + i * 9;
    const xIn = 6 + (i > 4 ? 1 : 0);
    const xOut = 18 - i * 1.1;
    const yH = 9 - i * 0.7;
    v.fillBox(xIn, -yH * 0.6, z0, xOut, yH, z0 + 10, i % 2 === 0 ? MAT.HULL_LIGHT : MAT.HULL_PANEL_ALT);
    v.fillBox(xOut - 1, -1, z0, xOut + 1, 2, z0 + 10, MAT.TRIM_BRONZE);
  }
  // Glowing forward targeting slit between booms
  v.fillBox(0, 0, 46, 5, 3, 62, MAT.EMIT_CYAN_BRIGHT);

  // Swept wide outer missile pod wings (x: 18..58, z: -60..+24) — signature silhouette!
  v.fillBox(18, -4, -56, 36, 4, 24, MAT.FRAME_STEEL);
  // Outer tall box-shaped missile launch racks with 8 visible recessed tubes per side (16 total front-facing!)
  v.fillBox(34, -12, -46, 58, 14, 20, MAT.HULL_MID);
  v.fillBox(36, 12, -42, 56, 16, 18, MAT.HULL_LIGHT);
  // Crisp thin leading/edge bronze rails + dark cooling groove (zero solid brown box side!)
  v.fillBox(55, 11, -46, 59, 14, 20, MAT.TRIM_BRONZE);
  v.fillBox(55, -12, -46, 59, -9, 20, MAT.TRIM_BRONZE);
  v.fillBox(56, -6, -40, 59, 7, 14, MAT.FRAME_BASALT);
  v.fillBox(57, -2, -32, 60, 2, 4, MAT.EMIT_CYAN);
  v.fillBox(34, -12, -26, 58, 14, -22, MAT.HULL_ACCENT);
  // Carve recessed front missile launch tubes filled with visible missile warheads!
  const missilePorts = [];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 2; row++) {
      const mx = 39 + col * 5;
      const my = -6 + row * 10;
      v.fillBox(mx - 1, my - 2, 12, mx + 1, my + 2, 20, MAT.FRAME_BASALT);
      v.fillBox(mx, my - 1, 15, mx, my + 1, 19, MAT.MISSILE_BODY);
      v.fillBox(mx, my, 19, mx, my, 21, MAT.EMIT_AMBER_HOT);
      missilePorts.push([mx, my, 21]);
      missilePorts.push([-mx, my, 21]);
    }
  }
  // Swept thin rear stabilizer fins
  v.fillBox(16, 6, -86, 28, 22, -52, MAT.HULL_LIGHT);
  v.fillBox(26, 8, -86, 29, 22, -62, MAT.TRIM_BRONZE);
  v.fillBox(14, -12, -88, 22, 12, -60, MAT.HULL_DARK);

  // 4 Sleek stern nozzles (2 inner + 2 wing pods)
  const nozzle = (cx, cy, zRim, r, core) => {
    v.fillBox(cx - r - 2, cy - r - 2, zRim, cx + r + 2, cy + r + 2, zRim + 14, MAT.THRUSTER_NOZZLE);
    v.fillBox(cx - r + 1, cy - r + 1, zRim - 1, cx + r - 1, cy + r - 1, zRim + 10, MAT.AIR);
    v.fillBox(cx - r + 2, cy - r + 2, zRim + 8, cx + r - 2, cy + r - 2, zRim + 12, core);
  };
  nozzle(9, 1, -94, 5, MAT.EMIT_CYAN_BRIGHT);
  nozzle(46, 1, -56, 6, MAT.EMIT_CYAN);

  return {
    mesh: v.mesh({ ao: true }),
    missilePorts,
    thrusters: [
      { pos: [9, 1, -95], radius: 6 },
      { pos: [-9, 1, -95], radius: 6 },
      { pos: [46, 1, -57], radius: 7 },
      { pos: [-46, 1, -57], radius: 7 },
    ],
    length: 198,
    width: 118,
    height: 36,
  };
}

/**
 * Build Auxiliary Shuttle 「梭影级」 — 26 voxels long (1/41.5 flagship!).
 */
export function buildShuttle() {
  const v = new VoxelVolume({ mirrorX: true });
  v.fillBox(0, -3, -12, 4, 3, 6, MAT.HULL_LIGHT);
  // Tiny split chevron nose echoing the fleet motif
  v.fillBox(2, -2, 6, 4, 2, 13, MAT.HULL_LIGHT);
  v.fillBox(0, -1, 6, 1, 1, 9, MAT.EMIT_CYAN);
  // Canopy & stub wings
  v.fillBox(0, 2, 1, 3, 4, 6, MAT.GLASS_TINT);
  v.fillBox(4, -2, -10, 9, 1, 1, MAT.FRAME_BASALT);
  v.fillBox(8, -1, -9, 10, 1, 0, MAT.TRIM_BRONZE);
  // Tiny rear twin glowing pips
  v.fillBox(2, -1, -13, 3, 1, -12, MAT.EMIT_CYAN_BRIGHT);
  return v.mesh({ ao: true });
}

/**
 * Build Physical Voxel Missile Projectile — 16 voxels long x 3x3!
 */
export function buildMissile() {
  const v = new VoxelVolume({ mirrorX: false });
  v.fillBox(-1, -1, -7, 1, 1, 4, MAT.MISSILE_BODY);
  v.fillBox(-1, -1, 5, 1, 1, 7, MAT.EMIT_AMBER_HOT);
  v.fillBox(0, 0, 8, 0, 0, 8, MAT.EMIT_AMBER_HOT);
  // Tiny stabilizing tail fins
  v.fillBox(-2, 0, -7, 2, 0, -4, MAT.FRAME_BASALT);
  v.fillBox(0, -2, -7, 0, 2, -4, MAT.FRAME_BASALT);
  // Bright rear motor nozzle
  v.fillBox(0, 0, -8, 0, 0, -7, MAT.EMIT_AMBER);
  return v.mesh({ ao: true });
}

/**
 * Build contoured faceted ellipsoid shield mesh (unit radius = 1.0, scaled per ship in instancing!).
 */
export function buildShieldShell(latSeg = 18, lonSeg = 28) {
  const verts = [];
  const idx = [];
  for (let i = 0; i <= latSeg; i++) {
    const v = i / latSeg;
    const phi = v * Math.PI;
    const sy = Math.cos(phi);
    const rr = Math.sin(phi);
    for (let j = 0; j <= lonSeg; j++) {
      const u = j / lonSeg;
      const theta = u * Math.PI * 2;
      const sx = rr * Math.cos(theta);
      const sz = rr * Math.sin(theta);
      // Slight faceted chevron pinch toward bow (+Z) so shields reflect ship silhouette!
      const pinch = sz > 0 ? 1.0 - sz * 0.22 : 1.0 - Math.abs(sz) * 0.08;
      verts.push(sx * pinch, sy * pinch, sz, sx, sy, sz);
    }
  }
  const stride = lonSeg + 1;
  for (let i = 0; i < latSeg; i++) {
    for (let j = 0; j < lonSeg; j++) {
      const a = i * stride + j;
      const b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return {
    vertices: new Float32Array(verts),
    indices: new Uint32Array(idx),
    indexCount: idx.length,
  };
}
