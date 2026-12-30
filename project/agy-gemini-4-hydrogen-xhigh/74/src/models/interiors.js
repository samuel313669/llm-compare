// Four Flagship Concept Interior Spaces at true VOXEL_SIZE = 1.0 scale,
// positioned at their exact anatomical coordinates inside the Flagship:
//   1. Through-Hangar:           x [54, 150],  y [-28, 36],   z [-160, 220] (380x96x64)
//   2. Power Core Atrium:        x [-126, 126],y [-126, 126], z [-410, -160] (252x252x250)
//   3. Command Bridge:           x [-65, 65],  y [54, 114],   z [-160, -30] (130x60x130)
//   4. Energy Conduit Corridor:  x [-52, 52],  y [-26, 46],   z [-30, 310] (104x72x340)

import { VoxelGrid } from '../voxelMesher.js';
import { MAT } from './palette.js';

export function buildInteriors() {
  return {
    hangar: buildThroughHangar(),
    atrium: buildPowerCoreAtrium(),
    bridge: buildCommandBridge(),
    corridor: buildConduitCorridor(),
  };
}

function buildThroughHangar() {
  const g = new VoxelGrid();
  const x0 = 54, x1 = 150, y0 = -28, y1 = 36, z0 = -160, z1 = 220;

  // Deck floor & dark substructure
  g.fillBox(x0, y0, z0, x1, y0 + 3, z1, MAT.DARK_FRAME);
  g.fillBox(x0 + 6, y0 + 2, z0 + 4, x1 - 4, y0 + 4, z1 - 4, MAT.ARMOR_ALT);

  // Longitudinal glowing runway guide lanes along center corridor (x in [88, 116])
  for (let gz = z0 + 12; gz < z1 - 12; gz += 16) {
    g.fillBox(90, y0 + 3, gz, 92, y0 + 5, gz + 9, MAT.GLOW_CYAN);
    g.fillBox(112, y0 + 3, gz, 114, y0 + 5, gz + 9, MAT.GLOW_CYAN);
    g.fillBox(101, y0 + 3, gz + 2, 103, y0 + 5, gz + 7, MAT.GLOW_AMBER);
  }

  // Ceiling structural ribs & recessed light wells (clear headroom below y = +22 in central aisle)
  g.fillBox(x0, y1 - 3, z0, x1, y1, z1, MAT.DARK_FRAME);
  for (let cz = z0 + 10; cz < z1 - 10; cz += 34) {
    // Upper overhead spanning bridge & lighting beam (y in [21, 33], leaving flight lane below y=21 clear!)
    g.fillBox(x0 + 2, 21, cz, x1 - 2, 33, cz + 10, MAT.TRIM_METAL);
    g.fillBox(x0 + 8, 20, cz + 3, x1 - 8, 23, cz + 7, MAT.ARMOR_PRIMARY);
    g.fillBox(88, 20, cz + 4, 116, 22, cz + 6, MAT.GLOW_CYAN);
  }

  // Inner starboard bulkhead wall (x = 54..58) with recessed docking alcoves
  g.fillBox(x0, y0 + 3, z0, x0 + 4, y1 - 3, z1, MAT.DARK_FRAME);
  const bayZs = [-128, -82, -36, 10, 56, 102, 148];
  const parkedCraftPositions = [];

  for (let i = 0; i < bayZs.length; i++) {
    const bz = bayZs[i];
    // Stepped alcove divider pillars along inner wall (x = 56..82)
    g.fillBox(x0 + 2, y0 + 3, bz - 18, x0 + 24, y1 - 5, bz - 13, MAT.ARMOR_PRIMARY);
    g.fillBox(x0 + 4, y0 + 3, bz - 19, x0 + 20, y1 - 6, bz - 12, MAT.TRIM_METAL);
    // Illuminated bay pad & rear status strips
    g.fillBox(x0 + 5, y0 + 3, bz - 10, x0 + 26, y0 + 5, bz + 10, MAT.DARK_VENT);
    g.fillBox(x0 + 5, y0 + 4, bz - 10, x0 + 7, y0 + 18, bz + 10, MAT.GLOW_BLUE);
    g.fillBox(x0 + 8, y0 + 4, bz - 1, x0 + 25, y0 + 5, bz + 1, MAT.GLOW_AMBER);
    // Abstract cantilevered maintenance gantry arm high above parked craft (y in [12, 22])
    g.fillBox(x0 + 4, 14, bz - 4, x0 + 25, 19, bz + 4, MAT.TRIM_METAL);
    g.fillBox(x0 + 21, 9, bz - 2, x0 + 24, 15, bz + 2, MAT.DARK_FRAME);
    g.fillBox(x0 + 22, 8, bz - 1, x0 + 23, 10, bz + 1, MAT.GLOW_AMBER);

    // Park craft at alternating/most bays facing launch aisle (+X/+Z)
    if (i !== 4) {
      parkedCraftPositions.push([x0 + 17, y0 + 9, bz]);
    }
  }

  // Outer starboard wall segments framing the grand exterior launch mouth (mouth is z in [-30, +190])
  g.fillBox(x1 - 5, y0 + 3, z0, x1, y1 - 3, -30, MAT.ARMOR_ALT);
  g.fillBox(x1 - 5, y0 + 3, 190, x1, y1 - 3, z1, MAT.ARMOR_ALT);
  // Outer docking bays in the aft enclosed section (z = -128, -82)
  for (const bz of [-128, -82]) {
    g.fillBox(x1 - 24, y0 + 3, bz - 17, x1 - 4, y1 - 5, bz - 12, MAT.ARMOR_PRIMARY);
    g.fillBox(x1 - 22, y0 + 4, bz - 8, x1 - 6, y0 + 5, bz + 8, MAT.DARK_VENT);
    g.fillBox(x1 - 7, y0 + 5, bz - 8, x1 - 5, y0 + 16, bz + 8, MAT.GLOW_CYAN);
    parkedCraftPositions.push([x1 - 15, y0 + 9, bz]);
  }

  // Aft Secondary Bulkhead Gate framing portal into Power Core Atrium (z = -160)
  // Portal cutout: x in [68, 122], y in [-24, 24]
  g.fillBox(x0, y0, z0 - 3, 68, y1, z0 + 4, MAT.DARK_FRAME);
  g.fillBox(122, y0, z0 - 3, x1, y1, z0 + 4, MAT.DARK_FRAME);
  g.fillBox(68, 22, z0 - 3, 122, y1, z0 + 4, MAT.TRIM_METAL);
  g.fillBox(66, -24, z0 - 2, 70, 22, z0 + 3, MAT.GLOW_CYAN);
  g.fillBox(120, -24, z0 - 2, 124, 22, z0 + 3, MAT.GLOW_CYAN);

  // Forward launch slot framing at z = +220 (x in [68, 126], y in [-16, 22])
  g.fillBox(x0, y0, z1 - 4, 68, y1, z1, MAT.ARMOR_PRIMARY);
  g.fillBox(126, y0, z1 - 4, x1, y1, z1, MAT.ARMOR_PRIMARY);
  g.fillBox(68, 20, z1 - 4, 126, y1, z1, MAT.TRIM_METAL);
  g.fillBox(68, -16, z1 - 3, 70, 20, z1 - 1, MAT.GLOW_AMBER);
  g.fillBox(124, -16, z1 - 3, 126, 20, z1 - 1, MAT.GLOW_AMBER);

  return {
    mesh: g.buildMesh({ includeTranslucent: true }),
    parkedCraftPositions,
  };
}

function buildPowerCoreAtrium() {
  const g = new VoxelGrid();
  const cx = 0, cy = 0, cz = -285;
  const half = 125;

  // Outer enclosing chamber wall (1-voxel inner skin; flagship cavity wraps outside)
  g.fillHollowBox(-half, -half, cz - half, half, half, cz + half, 1, MAT.DARK_FRAME);

  // Vertical outer wall rib pilasters & illuminated vertical ducts
  for (let i = -96; i <= 96; i += 48) {
    g.fillBox(i - 6, -half + 3, cz - half + 3, i + 6, half - 3, cz - half + 12, MAT.ARMOR_ALT);
    g.fillBox(i - 6, -half + 3, cz + half - 12, i + 6, half - 3, cz + half - 3, MAT.ARMOR_ALT);
    g.fillBox(i - 2, -half + 8, cz - half + 10, i + 2, half - 8, cz - half + 13, MAT.GLOW_BLUE);

    g.fillBox(-half + 3, -half + 3, cz + i - 6, -half + 12, half - 3, cz + i + 6, MAT.ARMOR_ALT);
    g.fillBox(half - 12, -half + 3, cz + i - 6, half - 3, half - 3, cz + i + 6, MAT.ARMOR_ALT);
    g.fillBox(half - 13, -half + 8, cz + i - 2, half - 10, half - 8, cz + i + 2, MAT.GLOW_BLUE);
  }

  // 5 Cantilevered Multi-Tiered Octagonal Balcony Rings (y = -88, -44, 0, +44, +88)
  // Crisp stepped octagonal motif eliminates 200k tiny stair tris while keeping open r in [68, 85] chasm!
  const tiers = [-88, -44, 0, 44, 88];
  const drawOctDeck = (ty, rOut, rIn, matDeck, matTrim, matGlow) => {
    const mO = Math.round(rOut * 0.707);
    const mI = Math.round(rIn * 0.707);
    g.fillBox(-rOut, ty - 3, cz - mO, rOut, ty + 2, cz + mO, matDeck);
    g.fillBox(-mO, ty - 3, cz - rOut, mO, ty + 2, cz + rOut, matDeck);
    g.carveBox(-rIn, ty - 4, cz - mI, rIn, ty + 3, cz + mI);
    g.carveBox(-mI, ty - 4, cz - rIn, mI, ty + 3, cz + rIn);
    // Glowing inner balcony rail trim
    g.fillSymBoxX(rIn, ty, cz - mI, rIn + 2, ty + 3, cz + mI, matGlow);
    g.fillBox(-mI, ty, cz + rIn, mI, ty + 3, cz + rIn + 2, matGlow);
    g.fillBox(-mI, ty, cz - rIn - 2, mI, ty + 3, cz - rIn, matGlow);
    g.fillSymBoxX(rIn + 2, ty - 4, cz - mI, rIn + 6, ty + 2, cz + mI, matTrim);
  };
  for (const ty of tiers) {
    drawOctDeck(ty, 124, 86, MAT.ARMOR_PRIMARY, MAT.TRIM_METAL, MAT.GLOW_CYAN);

    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const bx0 = dx === 0 ? -8 : (dx > 0 ? 86 : -122);
      const bx1 = dx === 0 ? 8 : (dx > 0 ? 122 : -86);
      const bz0 = dz === 0 ? cz - 8 : (dz > 0 ? cz + 86 : cz - 122);
      const bz1 = dz === 0 ? cz + 8 : (dz > 0 ? cz + 122 : cz - 86);
      g.fillBox(bx0, ty - 11, bz0, bx1, ty - 3, bz1, MAT.TRIM_METAL);
    }
  }

  // 4 Monumental Cross-Atrium Support Struts spanning outer wall -> Core Cage (r = 30 .. 122)
  // Placed strictly at y = -68 and y = +68 along X & Z axes so circular flight annulus stays unobstructed between tiers!
  for (const sy of [-72, 76]) {
    g.fillBox(-122, sy - 6, cz - 7, -30, sy + 6, cz + 7, MAT.TRIM_METAL);
    g.fillBox(30, sy - 6, cz - 7, 122, sy + 6, cz + 7, MAT.TRIM_METAL);
    g.fillBox(-7, sy - 6, cz - 122, 7, sy + 6, cz - 30, MAT.TRIM_METAL);
    g.fillBox(-7, sy - 6, cz + 30, 7, sy + 6, cz + 122, MAT.TRIM_METAL);
    // Glowing energy conduit pipes running along top of each giant support beam
    g.fillBox(-118, sy + 6, cz - 2, -32, sy + 8, cz + 2, MAT.GLOW_CYAN);
    g.fillBox(32, sy + 6, cz - 2, 118, sy + 8, cz + 2, MAT.GLOW_CYAN);
    g.fillBox(-2, sy + 6, cz - 118, 2, sy + 8, cz - 32, MAT.GLOW_CYAN);
    g.fillBox(-2, sy + 6, cz + 32, 2, sy + 8, cz + 118, MAT.GLOW_CYAN);
  }

  // Central Power Core Outer Frame Cage (x=0, z=-285, r=24..32)
  g.fillRingY(cx, cz, -122, -96, 36, 0, MAT.DARK_FRAME);
  g.fillRingY(cx, cz, 96, 122, 36, 0, MAT.DARK_FRAME);
  // 8 vertical armored containment ribs holding the glowing core
  for (const [rx, rz] of [
    [28, 0], [-28, 0], [0, 28], [0, -28],
    [20, 20], [-20, 20], [20, -20], [-20, -20],
  ]) {
    g.fillBox(rx - 4, -112, cz + rz - 4, rx + 4, 112, cz + rz + 4, MAT.TRIM_METAL);
    g.fillBox(rx - 2, -108, cz + rz - 2, rx + 2, 108, cz + rz + 2, MAT.DARK_FRAME);
  }
  // Upper & lower core collars
  for (const cyRing of [-86, -42, 42, 86]) {
    g.fillRingY(cx, cz, cyRing - 5, cyRing + 5, 34, 24, MAT.ARMOR_LIGHT);
  }

  // Carve Hangar entrance portal on +Z wall (x in [68, 122], y in [-24, 24])
  g.carveBox(68, -24, cz + half - 6, 122, 24, cz + half + 6);
  // Carve upper Bridge gallery exit shaft on +Z upper wall (x in [-32, 32], y in [48, 92])
  g.carveBox(-32, 48, cz + half - 6, 32, 92, cz + half + 6);

  // Separate Breathing Core Glow Column (dynamic brightness in shader!)
  const cg = new VoxelGrid();
  const drawOctCore = (y0, y1, rO, mat) => {
    const mO = Math.round(rO * 0.72);
    cg.fillBox(-rO, y0, -mO, rO, y1, mO, mat);
    cg.fillBox(-mO, y0, -rO, mO, y1, rO, mat);
  };
  drawOctCore(-96, 96, 18, MAT.GLOW_BLUE);
  drawOctCore(-92, 92, 12, MAT.GLOW_CYAN);
  drawOctCore(-68, 68, 7, MAT.GLOW_WHITE);
  for (let y = -76; y <= 76; y += 19) {
    drawOctCore(y - 2, y + 2, 23, MAT.GLOW_CYAN);
  }
  const coreGlowMesh = cg.buildMesh({ includeTranslucent: false });

  // 3 Counter-Rotating Segmented Octagonal Containment Rings
  const ringMeshes = [];
  const ringConfigs = [
    { rOut: 58, rIn: 48, h: 10 },
    { rOut: 66, rIn: 57, h: 8 },
    { rOut: 52, rIn: 42, h: 12 },
  ];
  for (const rc of ringConfigs) {
    const rg = new VoxelGrid();
    const mO = Math.round(rc.rOut * 0.72);
    const mI = Math.round(rc.rIn * 0.72);
    rg.fillBox(-rc.rOut, -rc.h / 2, -mO, rc.rOut, rc.h / 2, mO, MAT.ARMOR_PRIMARY);
    rg.fillBox(-mO, -rc.h / 2, -rc.rOut, mO, rc.h / 2, rc.rOut, MAT.ARMOR_PRIMARY);
    rg.carveBox(-rc.rIn, -rc.h, -mI, rc.rIn, rc.h, mI);
    rg.carveBox(-mI, -rc.h, -rc.rIn, mI, rc.h, rc.rIn);
    for (let deg = 0; deg < 360; deg += 45) {
      const rad = (deg * Math.PI) / 180;
      const mx = Math.round(Math.cos(rad) * (rc.rOut + 1));
      const mz = Math.round(Math.sin(rad) * (rc.rOut + 1));
      rg.fillBox(mx - 4, -rc.h / 2 - 2, mz - 4, mx + 4, rc.h / 2 + 2, mz + 4, MAT.TRIM_METAL);
      const gx = Math.round(Math.cos(rad) * (rc.rIn - 1));
      const gz = Math.round(Math.sin(rad) * (rc.rIn - 1));
      rg.fillBox(gx - 2, -2, gz - 2, gx + 2, 2, gz + 2, MAT.GLOW_CYAN);
    }
    rg.carveBox(-5, -rc.h, rc.rIn - 4, 5, rc.h, rc.rOut + 6);
    rg.carveBox(-5, -rc.h, -rc.rOut - 6, 5, rc.h, -rc.rIn + 4);
    ringMeshes.push(rg.buildMesh({ includeTranslucent: false }));
  }

  return {
    mesh: g.buildMesh({ includeTranslucent: true }),
    coreGlowMesh,
    ringMeshes,
    center: [cx, cy, cz],
  };
}

function buildCommandBridge() {
  const g = new VoxelGrid();
  // x in [-65, 65], y in [54, 114], z in [-160, -30]
  const z0 = -160, z1 = -30;

  // Main deck floor & sunken command well
  g.fillBox(-65, 54, z0, 65, 57, z1, MAT.DARK_FRAME);
  g.fillBox(-62, 56, z0 + 4, 62, 58, z1 - 4, MAT.ARMOR_ALT);

  // Side tiered command galleries (x in [+/-32, +/-64], stepping up to y=66)
  g.fillSymBoxX(32, 57, z0 + 6, 63, 66, z1 - 8, MAT.ARMOR_PRIMARY);
  g.fillSymBoxX(44, 66, z0 + 12, 63, 74, z1 - 16, MAT.ARMOR_ALT);
  // Glowing deck stair trims
  g.fillSymBoxX(31, 58, z0 + 8, 33, 60, z1 - 10, MAT.GLOW_BLUE);
  g.fillSymBoxX(43, 67, z0 + 14, 45, 69, z1 - 18, MAT.GLOW_CYAN);

  // Ordered groups of Console Stations along both wings + foreground parallax pillars
  const consoleZs = [-142, -118, -94, -70, -48];
  for (let i = 0; i < consoleZs.length; i++) {
    const cz = consoleZs[i];
    // Lower tier consoles (x = +/-24..+/-31)
    g.fillSymBoxX(22, 58, cz - 7, 30, 64, cz + 7, MAT.DARK_FRAME);
    g.fillSymBoxX(23, 63, cz - 6, 28, 66, cz + 6, MAT.TRIM_METAL);
    g.fillSymBoxX(24, 65, cz - 5, 26, 67, cz + 5, i % 2 === 0 ? MAT.GLOW_CYAN : MAT.GLOW_AMBER);
    // Upper tier consoles (x = +/-36..+/-42)
    g.fillSymBoxX(36, 66, cz - 7, 43, 72, cz + 7, MAT.DARK_FRAME);
    g.fillSymBoxX(37, 71, cz - 6, 41, 74, cz + 6, MAT.GLOW_CYAN);

    // Overhead suspended translucent voxel holographic display panels!
    g.fillSymBoxX(25, 76, cz - 6, 27, 86, cz + 6, MAT.GLASS_HOLO);
    g.fillSymBoxX(38, 82, cz - 7, 40, 93, cz + 7, MAT.GLASS_HOLO);
    // Mounting ceiling struts holding displays
    g.fillSymBoxX(25, 86, cz - 1, 27, 108, cz + 1, MAT.DARK_FRAME);
    g.fillSymBoxX(38, 93, cz - 1, 40, 108, cz + 1, MAT.DARK_FRAME);
  }

  // Tall foreground console framing column on port side (camera sweeps right past it at x=-38, z=-128)
  g.fillBox(-52, 66, -132, -46, 98, -124, MAT.TRIM_METAL);
  g.fillBox(-46, 76, -131, -44, 90, -125, MAT.GLOW_CYAN);

  // Central Tiered Command Dais & Holographic Projector Table (centered at (0, 58, -86))
  g.fillRingY(0, -86, 57, 61, 18, 0, MAT.ARMOR_PRIMARY);
  g.fillRingY(0, -86, 61, 64, 13, 0, MAT.DARK_FRAME);
  g.fillRingY(0, -86, 63, 66, 11, 9, MAT.GLOW_CYAN);
  g.fillRingY(0, -86, 64, 65, 9, 0, MAT.GLOW_BLUE);
  // Translucent tactical hologram enclosure ring above table
  g.fillRingY(0, -86, 67, 74, 16, 15, MAT.GLASS_HOLO);

  // Overhead Vaulted Arch Ribs (y = 98..113) & Wall Columns
  g.fillBox(-65, 110, z0, 65, 114, z1, MAT.DARK_FRAME);
  for (const az of [-148, -112, -76, -42]) {
    g.fillBox(-64, 58, az - 4, -56, 112, az + 4, MAT.TRIM_METAL);
    g.fillBox(56, 58, az - 4, 64, 112, az + 4, MAT.TRIM_METAL);
    g.fillBox(-60, 100, az - 4, 60, 112, az + 4, MAT.TRIM_METAL);
    g.fillBox(-44, 98, az - 2, 44, 101, az + 2, MAT.GLOW_BLUE);
  }

  // Forward Panoramic Viewport Frame (z = -32..-28, open window x in [-54, 54], y in [64, 96])
  g.fillBox(-65, 56, z1 - 4, -54, 112, z1, MAT.ARMOR_ALT);
  g.fillBox(54, 56, z1 - 4, 65, 112, z1, MAT.ARMOR_ALT);
  g.fillBox(-54, 96, z1 - 4, 54, 112, z1, MAT.TRIM_METAL);
  g.fillBox(-54, 56, z1 - 4, 54, 64, z1, MAT.DARK_FRAME);

  // Carve rear gallery entry from Power Core Atrium (z = -160, x in [-32, 32], y in [56, 92])
  g.carveBox(-32, 56, z0 - 4, 32, 92, z0 + 6);
  // Carve forward-right floor drop hatch into Energy Conduit Corridor (x in [-18, 18], z in [-44, -26])
  g.carveBox(-18, 52, -46, 18, 60, -28);
  g.fillBox(-20, 56, -48, -18, 62, -30, MAT.GLOW_AMBER);
  g.fillBox(18, 56, -48, 20, 62, -30, MAT.GLOW_AMBER);

  // Miniature voxel dot for animated Holographic Tactical Fleet Display
  const dotGrid = new VoxelGrid();
  dotGrid.fillBox(0, 0, 0, 1, 1, 1, MAT.GLOW_CYAN);
  const holoDotMesh = dotGrid.buildMesh({ includeTranslucent: false });

  const flagMiniGrid = new VoxelGrid();
  flagMiniGrid.fillBox(-1, -1, -4, 1, 1, 4, MAT.GLOW_WHITE);
  flagMiniGrid.fillBox(-2, 0, -2, 2, 1, 2, MAT.GLOW_CYAN);
  const holoFlagMesh = flagMiniGrid.buildMesh({ includeTranslucent: false });

  return {
    mesh: g.buildMesh({ includeTranslucent: true }),
    holoDotMesh,
    holoFlagMesh,
    tableCenter: [0, 72, -86],
  };
}

function buildConduitCorridor() {
  const g = new VoxelGrid();
  // x in [-52, 52], y in [-26, 46], z in [-30, 310] (340 long)
  const z0 = -30, z1 = 310;

  // Floor trench & lower central plasma rail channel
  g.fillBox(-52, -26, z0, 52, -22, z1, MAT.DARK_FRAME);
  g.fillBox(-22, -22, z0, 22, -16, z1, MAT.ARMOR_ALT);
  g.fillBox(-8, -18, z0, 8, -15, z1, MAT.DARK_VENT);
  g.fillBox(-3, -17, z0 + 4, 3, -15, z1 - 4, MAT.GLOW_BLUE);

  // Ceiling spine & upper glowing rail channel
  g.fillBox(-52, 42, z0, 52, 46, z1, MAT.DARK_FRAME);
  g.fillBox(-16, 36, z0, 16, 42, z1, MAT.ARMOR_ALT);
  g.fillBox(-4, 34, z0 + 4, 4, 37, z1 - 4, MAT.GLOW_CYAN);

  // Outer armored corridor walls (x = +/-46..+/-52)
  g.fillSymBoxX(46, -24, z0, 52, 44, z1, MAT.DARK_FRAME);

  // 8 Colossal Repeating Frame Arch Bays + Tall Capacitor Loader Towers (every 42 voxels)
  for (let bz = -14; bz <= 284; bz += 42) {
    // Giant structural arch pillars framing central clear flying lane (x in [-20, 20], y in [-14, 34])
    g.fillSymBoxX(24, -22, bz - 5, 48, 42, bz + 5, MAT.ARMOR_PRIMARY);
    g.fillSymBoxX(20, -20, bz - 4, 26, 40, bz + 4, MAT.TRIM_METAL);
    g.fillBox(-48, 34, bz - 5, 48, 44, bz + 5, MAT.TRIM_METAL);
    // Glowing vertical conduit slots inside each bay pillar
    g.fillSymBoxX(20, -10, bz - 1, 22, 30, bz + 1, MAT.GLOW_CYAN);

    // Tall intermediate loader rack modules between bays (z = bz + 12 .. bz + 30)
    if (bz + 28 < z1) {
      g.fillSymBoxX(26, -18, bz + 10, 44, 34, bz + 32, MAT.DARK_FRAME);
      // Ordered horizontal energy rail slots & vertical glow cores
      for (let ry = -8; ry <= 24; ry += 10) {
        g.fillSymBoxX(24, ry - 2, bz + 12, 32, ry + 2, bz + 30, MAT.ARMOR_ALT);
        g.fillSymBoxX(23, ry - 1, bz + 14, 25, ry + 1, bz + 28, MAT.GLOW_AMBER);
      }
      g.fillSymBoxX(34, -14, bz + 18, 38, 30, bz + 24, MAT.GLOW_BLUE);
    }
  }

  // Far Forward Breech Cavity Chamber at z in [290, 316] (wider glowing accelerator throat!)
  g.fillBox(-48, -24, 294, -22, 42, 314, MAT.TRIM_METAL);
  g.fillBox(22, -24, 294, 48, 42, 314, MAT.TRIM_METAL);
  g.fillBox(-48, 26, 294, 48, 44, 314, MAT.ARMOR_LIGHT);
  // Glowing breech aperture rim opening out into the bow canyon
  g.fillSymBoxX(21, -16, 296, 24, 24, 312, MAT.GLOW_CYAN);
  g.fillBox(-24, 23, 296, 24, 27, 312, MAT.GLOW_CYAN);

  // Carve rear ceiling drop portal from Command Bridge (z in [-30, -6], x in [-18, 18], y in [26, 48])
  g.carveBox(-18, 24, -32, 18, 48, -4);
  // Carve forward central breech canyon clear to bow (x in [-21, 21], y in [-16, 22], z in [290, 316])
  g.carveBox(-21, -16, 290, 21, 22, 316);

  // Dynamic Animated Abstract Mechanical Clamp Assembly (clamps slide inward/outward along X)
  const clampGrid = new VoxelGrid();
  clampGrid.fillBox(-4, -8, -4, 4, 8, 4, MAT.TRIM_METAL);
  clampGrid.fillBox(-6, -5, -3, -2, 5, 3, MAT.ARMOR_LIGHT);
  clampGrid.fillBox(-7, -2, -2, -5, 2, 2, MAT.GLOW_CYAN);
  const clampMesh = clampGrid.buildMesh({ includeTranslucent: false });

  // Dynamic Animated Advancing Energy Light Block (4x4x10 voxel projectile/cell)
  const blockGrid = new VoxelGrid();
  blockGrid.fillBox(-2, -2, -5, 2, 2, 5, MAT.GLOW_CYAN);
  blockGrid.fillBox(-1, -1, -3, 1, 1, 3, MAT.GLOW_WHITE);
  blockGrid.fillBox(-2, -2, -6, 2, 2, -5, MAT.TRIM_METAL);
  blockGrid.fillBox(-2, -2, 5, 2, 2, 6, MAT.GLOW_AMBER);
  const energyBlockMesh = blockGrid.buildMesh({ includeTranslucent: false });

  return {
    mesh: g.buildMesh({ includeTranslucent: true }),
    clampMesh,
    energyBlockMesh,
  };
}
