// Four Monumental 1x1x1 Voxel Flagship Interior Concept Spaces & Dynamic Sub-Assemblies:
// 1. Starboard Through-Hangar (贯通式机库, 360 voxels long, embedded in Flagship X:+36..+136, Y:-24..+38, Z:-180..+180)
// 2. Broad Command Bridge (宽阔舰桥, 136x140x60 voxels, embedded in Flagship Dorsal Citadel X:-68..+68, Y:+45..+106, Z:+34..+174)
// 3. Power Core Atrium (动力核心中庭, 256x260x240 voxels, 6 ring/fork platform tiers + breathing core + 3 rotating rings)
// 4. Energy Loading & Conduit Corridor (能量装填与导能长廊, 376x108x76 voxels, 8 portal bays + advancing energy blocks + opening/closing clamps)

import { MAT, VoxelGrid, SteppedVoxelBuilder } from './voxelBuilder.js';
import { EMIT_GROUP } from './fleetModels.js';
import { mix } from './math.js';

// ---------------------------------------------------------------------------
// 1. Starboard Through-Hangar (贯通式机库: Flagship local coords X: +35..+136, Y: -24..+38, Z: -180..+180)
// ---------------------------------------------------------------------------
export function buildHangarInteriorModel(shuttleModel) {
  const b = new SteppedVoxelBuilder(14000);

  // Flight deck floor details & recessed central guide trench (X: 36..136, Y: -24..-21, Z: -180..+180)
  b.box(36, -24, -180, 136, -22, 180, MAT.DARK_STRUCT);
  // Twin raised landing deck strips & central recessed runway guide channel around X = 90
  b.box(58, -22, -176, 82, -21, 176, MAT.HULL_MID);
  b.box(98, -22, -176, 132, -21, 176, MAT.HULL_MID);

  // Converging amber & cyan runway guide voxel chevrons along Z: -170..+170
  for (let z = -168; z <= 168; z += 16) {
    b.box(85, -22, z - 3, 88, -21, z + 3, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    b.box(92, -22, z - 3, 95, -21, z + 3, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    if ((z + 168) % 32 === 0) {
      b.box(80, -21, z - 1, 84, -20, z + 1, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
      b.box(96, -21, z - 1, 100, -20, z + 1, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
    }
  }

  // Inner Port Wall Recessed Docking Alcoves (数排停泊凹位沿两侧后退: 6 bays x 2 tiers!)
  const dockedShuttlePoses = [];
  const maintenanceArmMounts = [];

  for (let bay = 0; bay < 6; bay++) {
    const bz0 = -162 + bay * 54;
    const bz1 = bz0 + 42;
    const bMid = (bz0 + bz1) * 0.5;

    // Heavy stepped divider buttress between docking bays (Z: bz1..bz1+12)
    b.box(35, -22, bz1, 66, 38, bz1 + 12, MAT.HULL_LIGHT);
    b.box(62, -20, bz1 + 2, 68, 34, bz1 + 10, MAT.BRONZE_TRIM);
    b.box(66, -14, bz1 + 4, 68, 26, bz1 + 8, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);

    // Recessed back wall inside alcove
    b.box(35, -22, bz0, 42, 38, bz1, MAT.DARK_MECH);
    b.box(41, -14, bz0 + 8, 43, -10, bz1 - 8, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
    b.box(41, 14, bz0 + 8, 43, 18, bz1 - 8, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);

    // Upper mezzanine docking shelf (Y: +5..+8)
    b.box(42, 5, bz0, 64, 8, bz1, MAT.HULL_MID);
    b.box(61, 7, bz0 + 4, 65, 9, bz1 - 4, MAT.BRONZE_TRIM);

    // Landing pad markings
    b.box(46, -21, bMid - 10, 62, -20, bMid + 10, MAT.DARK_MECH);
    b.box(48, -20, bMid - 8, 50, -19, bMid + 8, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);

    // Stamp parked shuttles in selected alcoves (leave 2 bays active for departing/arriving shuttles!)
    if (bay !== 1 && bay !== 4) {
      dockedShuttlePoses.push({ pos: [54, -15, bMid], yaw: Math.PI * 0.5 });
    }
    if (bay % 2 === 0) {
      dockedShuttlePoses.push({ pos: [54, 13, bMid], yaw: Math.PI * 0.5 });
    }

    // Mount points for cantilevered abstract maintenance arms
    maintenanceArmMounts.push({ pos: [60, 2, bz0 + 8], side: 1, phase: bay * 0.9 });
  }

  // Outer Starboard Aft & Forward Alcove Bays (outside the 252-voxel side opening, Z: -180..-128 and +128..+180)
  for (const zRange of [[-176, -132], [132, 176]]) {
    const [az0, az1] = zRange;
    const amid = (az0 + az1) * 0.5;
    b.box(108, -21, az0 + 4, 130, -19, az1 - 4, MAT.DARK_MECH);
    b.box(126, -19, az0 + 8, 128, -18, az1 - 8, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
    b.box(108, 6, az0, 134, 9, az1, MAT.HULL_MID);
    dockedShuttlePoses.push({ pos: [118, -14, amid], yaw: -Math.PI * 0.4 });
    maintenanceArmMounts.push({ pos: [124, 22, amid], side: -1, phase: amid * 0.05 });
  }

  // 5 Spanning Overhead Gantry Bridges & Dark Ceiling Ribs (上方横跨的桥架与顶层梁架, Y: +21..+38)
  for (let gz = -136; gz <= 136; gz += 68) {
    // Main transverse stepped bridge girder leaving Y: -21..+21 open for shuttles & camera!
    b.box(36, 22, gz - 6, 134, 30, gz + 6, MAT.HULL_MID);
    b.box(44, 20, gz - 4, 126, 22, gz + 4, MAT.DARK_MECH);
    b.box(56, 25, gz - 7, 114, 28, gz + 7, MAT.BRONZE_TRIM);
    // Underside signal beacon strip
    b.box(78, 19, gz - 2, 102, 20, gz + 2, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    // Upper dark ceiling vault beams
    b.box(36, 30, gz - 10, 134, 38, gz + 10, MAT.DARK_STRUCT);
  }
  // Longitudinal ceiling crane rails & recessed light strips
  b.box(72, 33, -178, 78, 38, 178, MAT.DARK_MECH);
  b.box(102, 33, -178, 108, 38, 178, MAT.DARK_MECH);
  for (let z = -160; z <= 160; z += 32) {
    b.box(84, 36, z - 8, 96, 38, z + 8, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
  }

  // Deep Second Portal Arch at Forward End (深处第二重舱口与远端光线, Z: +168..+184) & Aft Blast Portal (Z: -184..-168)
  for (const pz of [-176, 176]) {
    b.box(36, -22, pz - 5, 68, 38, pz + 5, MAT.HULL_LIGHT);
    b.box(112, -22, pz - 5, 136, 38, pz + 5, MAT.HULL_LIGHT);
    b.box(68, 18, pz - 5, 112, 38, pz + 5, MAT.HULL_MID);
    // Glowing portal frame lining around the through-opening (X: 68..112, Y: -21..+18)
    b.box(67, -21, pz - 3, 69, 18, pz + 3, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    b.box(111, -21, pz - 3, 113, 18, pz + 3, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
    b.box(68, 17, pz - 3, 112, 19, pz + 3, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);
  }

  // Stamp static parked shuttles directly or keep poses for instanced rendering (instanced is super fast & clean!)
  const meshes = b.finalize();
  return {
    opaque: meshes.opaque,
    glass: meshes.glass,
    dockedShuttlePoses,
    maintenanceArmMounts,
  };
}

// Abstract Non-Humanoid Cantilevered Hangar Maintenance Arm (抽象维修构架)
export function buildMaintenanceArmModel() {
  const g = new VoxelGrid(22, 14, 12, -2, -7, -6);
  // Shoulder mount block
  g.fillBox(-2, -3, -4, 3, 3, 4, MAT.BRONZE_TRIM);
  // Stepped twin boom rails (tuning-fork motif!)
  g.fillBox(3, 1, -3, 13, 4, 3, MAT.DARK_MECH);
  g.fillBox(11, -4, -2, 18, 2, 2, MAT.HULL_MID);
  // Twin abstract calibration prongs (non-humanoid!)
  g.fillBox(16, -6, -4, 19, -3, -1, MAT.BRONZE_TRIM);
  g.fillBox(16, -6, 1, 19, -3, 4, MAT.BRONZE_TRIM);
  g.fillBox(18, -6, -3, 20, -4, -2, MAT.EMIT_AMBER, EMIT_GROUP.AMBIENT);
  g.fillBox(18, -6, 2, 20, -4, 3, MAT.EMIT_CYAN, EMIT_GROUP.AMBIENT);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
  };
}

// ---------------------------------------------------------------------------
// 2. Broad Command Bridge (宽阔的舰桥: Flagship Dorsal Citadel X: -66..+66, Y: +45..+105, Z: +35..+173)
//    Dimensions: 132 wide x 138 deep x 60 tall, looking out 116-wide forward panoramic opening!
// ---------------------------------------------------------------------------
export function buildBridgeInteriorModel() {
  const b = new SteppedVoxelBuilder(16000);

  // Main sunken atrium deck & stepped side gallery terraces (Y: 45..64)
  b.box(-66, 44, 35, 66, 47, 173, MAT.DARK_STRUCT);
  // Central walkway aisle leading toward Command Nexus & Panoramic Window
  b.box(-22, 47, 38, 22, 49, 170, MAT.HULL_MID);
  for (let z = 46; z <= 162; z += 14) {
    b.symBoxX(19, 48, z - 3, 21, 50, z + 3, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
  }

  // Central Command Nexus (指挥中枢: centered at X = 0, Z = 108)
  // Multi-tiered octagonal stepped base (层叠基座)
  b.extrudeRasterXZ(-24, 84, 48, 48, 48, 52, (x, z) => {
    const d = Math.max(Math.abs(x), Math.abs(z - 108), (Math.abs(x) + Math.abs(z - 108)) * 0.72);
    if (d <= 21) return d >= 19 ? MAT.BRONZE_TRIM : MAT.HULL_LIGHT;
    return null;
  });
  b.extrudeRasterXZ(-18, 90, 36, 36, 52, 56, (x, z) => {
    const d = Math.max(Math.abs(x), Math.abs(z - 108), (Math.abs(x) + Math.abs(z - 108)) * 0.72);
    if (d <= 15) return d >= 13 ? MAT.DARK_MECH : MAT.HULL_MID;
    return null;
  });
  b.extrudeRasterXZ(-14, 94, 28, 28, 56, 60, (x, z) => {
    const r = Math.hypot(x, z - 108);
    if (r <= 6) return { mat: MAT.EMIT_WHITE_CYAN, group: EMIT_GROUP.PULSE_FLOW };
    if (r <= 11) return r >= 9 ? MAT.BRONZE_TRIM : MAT.DARK_STRUCT;
    return null;
  });

  // Suspended Overhead Display Crown above Nexus (悬起的显示结构, Y: 82..104)
  b.extrudeRasterXZ(-22, 86, 44, 44, 86, 92, (x, z) => {
    const r = Math.hypot(x, z - 108);
    if (r >= 13 && r <= 20) return r <= 15 ? { mat: MAT.EMIT_CYAN, group: EMIT_GROUP.AMBIENT } : MAT.HULL_MID;
    return null;
  });
  b.box(-10, 92, 98, 10, 104, 118, MAT.DARK_MECH);
  // Translucent curved/stepped tactical ring screens hanging around the Nexus upper zone
  b.symBoxX(15, 76, 96, 17, 85, 120, MAT.GLASS_CYAN);
  b.box(-13, 77, 122, 13, 85, 124, MAT.GLASS_CYAN);

  // 3 Stepped Side Control Platform Tiers (两侧和不同高度的平台向远处排开)
  const tiers = [
    { x0: 25, x1: 38, y: 50, zStart: 46, zEnd: 158, stepZ: 22 },
    { x0: 39, x1: 52, y: 56, zStart: 42, zEnd: 152, stepZ: 24 },
    { x0: 53, x1: 66, y: 63, zStart: 38, zEnd: 146, stepZ: 26 },
  ];

  for (const tier of tiers) {
    // Platform deck & dark under-riser with subtle cyan step glow
    b.symBoxX(tier.x0, 46, tier.zStart - 4, tier.x1, tier.y, tier.zEnd + 4, MAT.HULL_LIGHT);
    b.symBoxX(tier.x0 - 1, tier.y - 2, tier.zStart, tier.x0, tier.y, tier.zEnd, MAT.BRONZE_TRIM);
    b.symBoxX(tier.x0 - 1, tier.y - 4, tier.zStart + 4, tier.x0, tier.y - 3, tier.zEnd - 4, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);

    // Repeating Console Desks + Glowing Voxel Interfaces + Suspended Display Boards
    for (let cz = tier.zStart + 4; cz < tier.zEnd - 8; cz += tier.stepZ) {
      const cx0 = tier.x0 + 2;
      const cx1 = tier.x1 - 3;
      const cy = tier.y;
      // Console base & angled desk top facing inward/forward
      b.symBoxX(cx0, cy, cz, cx1, cy + 5, cz + 12, MAT.DARK_MECH);
      b.symBoxX(cx0 - 1, cy + 4, cz + 1, cx1 - 2, cy + 6, cz + 11, MAT.HULL_MID);
      // Glowing desk UI surface (alternating cyan and amber data strips!)
      b.symBoxX(cx0, cy + 6, cz + 2, cx0 + 4, cy + 7, cz + 7, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
      b.symBoxX(cx0 + 5, cy + 6, cz + 4, cx1 - 3, cy + 7, cz + 10, MAT.EMIT_AMBER, 1.0, EMIT_GROUP.AMBIENT);

      // Suspended translucent display panels floating above the consoles (上方悬着大小不同的显示板与投影层)
      const screenH = 6 + ((cz >> 2) % 4);
      b.symBoxX(cx0 + 1, cy + 10, cz + 1, cx0 + 2, cy + 10 + screenH, cz + 11, MAT.GLASS_CYAN);
      b.symBoxX(cx0 + 1, cy + 10 + screenH, cz + 1, cx0 + 3, cy + 11 + screenH, cz + 11, MAT.DARK_MECH);
      // Secondary forward-facing floating projection card
      b.symBoxX(cx0 + 2, cy + 9, cz + 12, cx1 - 2, cy + 15, cz + 13, MAT.GLASS_CYAN);
    }
  }

  // Spanning Overhead Ceiling Arches & Side Pillars (两侧框架和上方跨越的构件把中枢包围起来)
  for (let az = 52; az <= 156; az += 26) {
    // Side vertical structural ribs
    b.symBoxX(61, 63, az - 3, 67, 104, az + 3, MAT.DARK_MECH);
    b.symBoxX(56, 88, az - 3, 62, 104, az + 3, MAT.HULL_MID);
    // Spanning ceiling truss across entire 132-voxel hall
    b.box(-62, 98, az - 3, 62, 105, az + 3, MAT.HULL_MID);
    b.box(-46, 95, az - 2, 46, 98, az + 2, MAT.DARK_MECH);
    // Soft downward ceiling light strip on arch inner edge
    b.symBoxX(26, 94, az - 1, 44, 95, az + 1, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
  }

  // Forward Panoramic Observation Frame Interior Sill & Side Jambs (前方宽阔的观景开口 Z = 166..174)
  b.box(-62, 47, 166, 62, 57, 173, MAT.DARK_MECH);
  b.box(-54, 56, 167, 54, 58, 171, MAT.BRONZE_TRIM);
  b.box(-46, 57, 168, 46, 58, 170, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);
  b.symBoxX(58, 57, 166, 66, 96, 174, MAT.HULL_MID);

  const meshes = b.finalize();
  return {
    opaque: meshes.opaque,
    glass: meshes.glass,
    holoOrigin: [0, 66, 114],
  };
}

// Animated 3D Voxel Fleet Hologram for the Command Bridge Nexus
// (前方呈现舰队的简化立体图形，舰船光点、航迹和线带持续移动)
export function buildBridgeHoloFleetNodeModel() {
  const g = new VoxelGrid(8, 4, 14, -4, -2, -7);
  // Simplified miniature dual-prong voxel ship hologram!
  g.fillBox(-2, -1, -5, 2, 1, 2, MAT.GLASS_CYAN);
  g.symFillBoxX(1, 0, 2, 3, 1, 6, MAT.EMIT_CYAN, EMIT_GROUP.PULSE_FLOW);
  g.fillBox(-1, 0, -6, 1, 1, -5, MAT.EMIT_AMBER, EMIT_GROUP.PULSE_FLOW);
  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
  };
}

// ---------------------------------------------------------------------------
// 3. Power Core Atrium (动力核心中庭: 256 wide x 260 tall x 240 deep)
//    Local space centered at (0, 0, 0): X: -128..+128, Y: -130..+130, Z: -120..+120
// ---------------------------------------------------------------------------
export function buildPowerCoreAtriumModel() {
  const b = new SteppedVoxelBuilder(32000);

  // Outer Cylindrical/Octagonal Stepped Enclosure Walls (R: 114..128, Y: -130..+130)
  for (let yBand = -128; yBand < 128; yBand += 32) {
    b.extrudeRasterXZ(-128, -124, 256, 248, yBand, yBand + 30, (x, z) => {
      const oct = Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.72);
      if (oct < 114) return null;
      if (oct <= 126) {
        // Vertical structural wall ribs every 30 deg / axis
        const isRib = Math.abs(x) < 12 || Math.abs(z) < 12 || Math.abs(Math.abs(x) - Math.abs(z)) < 10;
        if (isRib && oct < 118) return MAT.HULL_MID;
        return MAT.DARK_STRUCT;
      }
      return null;
    });
    // Recessed horizontal dark wall band with subtle cyan ambient slots
    b.extrudeRasterXZ(-124, -124, 248, 248, yBand + 30, yBand + 32, (x, z) => {
      const oct = Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.72);
      if (oct >= 116 && oct <= 124) {
        return (Math.abs(x) < 20 || Math.abs(z) < 20)
          ? { mat: MAT.EMIT_CYAN, group: EMIT_GROUP.PULSE_FLOW }
          : MAT.DARK_MECH;
      }
      return null;
    });
  }

  // Top & Bottom Monumental Polar Caps (Y: -132..-120 and +120..+132) + Axial Core Columns
  for (const signY of [-1, 1]) {
    const y0 = signY > 0 ? 118 : -130;
    const y1 = signY > 0 ? 130 : -118;
    b.box(-126, y0, -122, 126, y1, 122, MAT.DARK_STRUCT);
    // Stepped polar socket reaching toward central core (Y: +-52..+-118)
    for (let s = 0; s < 6; s++) {
      const sy0 = signY > 0 ? 54 + s * 11 : -120 + (5 - s) * 11;
      const sy1 = sy0 + 11;
      const rad = 14 + s * 5;
      b.extrudeRasterXZ(-rad - 2, -rad - 2, (rad + 2) * 2, (rad + 2) * 2, sy0, sy1, (x, z) => {
        const r = Math.hypot(x, z);
        if (r < 8) return { mat: MAT.EMIT_WHITE_CYAN, group: EMIT_GROUP.PULSE_FLOW };
        if (r <= rad) return r >= rad - 3 ? MAT.BRONZE_TRIM : MAT.HULL_MID;
        return null;
      });
    }
  }

  // 6 Multi-Elevation Ring & Bifurcated Tuning-Fork Platforms (四五层以上的环形或分叉平台沿高度展开)
  // Notice: Wide clear void around the core (inner radius 64..78 voxels!)
  const levelYs = [-102, -62, -22, 18, 58, 98];
  for (let li = 0; li < levelYs.length; li++) {
    const py = levelYs[li];
    const innerR = 68 + (li % 2) * 8; // 68 or 76 -> huge airy void around core R=54!
    const forkAngleOffset = (li % 2) * 0.5;

    b.extrudeRasterXZ(-118, -118, 236, 236, py, py + 5, (x, z) => {
      const r = Math.hypot(x, z);
      // Outer gallery ring (R: innerR..115) with bifurcated cutouts & tuning-fork prongs jutting inward to R=58!
      if (r >= innerR && r <= 115) {
        // Carve 4 dramatic open atrium lightwells between bifurcated deck segments
        const ang = Math.atan2(z, x) + forkAngleOffset;
        const sector = Math.sin(ang * 4);
        if (sector < -0.62 && r < 98) return null;
        if (Math.abs(r - innerR) < 2.2) return MAT.BRONZE_TRIM;
        return li % 2 === 0 ? MAT.HULL_LIGHT : MAT.HULL_MID;
      }
      // 4 Bifurcated cantilevered twin-prong observation spurs reaching toward the core (R: 56..innerR)
      if (r >= 56 && r < innerR) {
        const ax = Math.abs(x);
        const az = Math.abs(z);
        // Twin prongs straddling X=0 (at x in [5..13]) and Z=0 (at z in [5..13])
        if ((ax >= 5 && ax <= 12 && az > 54) || (az >= 5 && az <= 12 && ax > 54)) {
          return r < 60 ? MAT.BRONZE_TRIM : MAT.HULL_LIGHT;
        }
      }
      return null;
    });

    // Under-platform structural soffit ring & glowing rim conduit catching core light
    b.extrudeRasterXZ(-116, -116, 232, 232, py - 3, py, (x, z) => {
      const r = Math.hypot(x, z);
      if (r >= innerR + 3 && r <= innerR + 9) return MAT.DARK_MECH;
      if (r >= innerR + 1 && r < innerR + 3) {
        return { mat: li % 2 === 0 ? MAT.EMIT_CYAN : MAT.EMIT_AMBER, group: EMIT_GROUP.PULSE_FLOW };
      }
      return null;
    });
  }

  // 8 Monumental Stepped Diagonal Buttress Struts from Outer Walls to Core Collar
  // (几组巨大的支撑从舱壁伸向核心，流光顺连接结构向外延伸)
  const diagDirs = [
    [1, 1], [-1, 1], [1, -1], [-1, -1],
  ];
  for (const [dx, dz] of diagDirs) {
    for (const signY of [-1, 1]) {
      // Steps from outer wall (R ~ 112, Y ~ +-92) inward to core polar collar (R ~ 24, Y ~ +-52)
      for (let s = 0; s < 11; s++) {
        const t = s / 10;
        const rad = mix(108, 24, t);
        const cx = Math.round(dx * rad * 0.7071);
        const cz = Math.round(dz * rad * 0.7071);
        const cy = Math.round(signY * mix(90, 50, t));
        b.box(cx - 7, cy - 6, cz - 7, cx + 7, cy + 6, cz + 7, s % 3 === 0 ? MAT.BRONZE_TRIM : MAT.HULL_MID);
        b.box(cx - 5, cy - 8, cz - 5, cx + 5, cy - 5, cz + 5, MAT.DARK_MECH);
        // Flowing energy vein along the inner face of every buttress!
        b.box(cx - 2, cy - 2, cz - 2, cx + 2, cy + 2, cz + 2, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.PULSE_FLOW);
      }
    }
  }

  // Central Reactor Core Static Outer Cage & Glowing Breathing Inner Heart (Y: -42..+42, R <= 24)
  const coreGrid = new VoxelGrid(52, 88, 52, -26, -44, -26);
  for (let iz = 0; iz < 52; iz++) {
    const z = iz - 26;
    for (let iy = 0; iy < 88; iy++) {
      const y = iy - 44;
      for (let ix = 0; ix < 52; ix++) {
        const x = ix - 26;
        const rXZ = Math.hypot(x, z);
        const r3 = Math.hypot(x, y * 0.68, z);

        // Inner blazing plasma heart (R3 <= 15) with carved dark lattice veins
        if (r3 <= 15) {
          const vein = (Math.abs(x) <= 2 || Math.abs(y) <= 2 || Math.abs(z) <= 2);
          if (r3 <= 10) {
            coreGrid.set(x, y, z, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.PULSE_FLOW);
          } else if (vein) {
            coreGrid.set(x, y, z, MAT.EMIT_AMBER, EMIT_GROUP.PULSE_FLOW);
          } else {
            coreGrid.set(x, y, z, MAT.EMIT_CYAN, EMIT_GROUP.PULSE_FLOW);
          }
        } else if (r3 >= 19 && r3 <= 24) {
          // Voxel outer containment cage ribs (体素外构架)
          const onMeridian = Math.abs(x) <= 4 || Math.abs(z) <= 4;
          const onCollar = Math.abs(Math.abs(y) - 18) <= 3 || Math.abs(y) <= 3;
          if (onMeridian || onCollar) {
            coreGrid.set(x, y, z, onCollar && rXZ > 21 ? MAT.BRONZE_TRIM : MAT.DARK_MECH);
          } else if (Math.abs(Math.abs(y) - 10) <= 1 && (Math.abs(x) <= 7 || Math.abs(z) <= 7)) {
            coreGrid.set(x, y, z, MAT.GLASS_CYAN);
          }
        }
      }
    }
  }
  const coreBufs = coreGrid.buildBuffers();
  b.stampBuffers(coreBufs, 0, 0, 0, false);

  // Build the 3 Independent Counter-Rotating & Phase-Offset Containment Rings!
  // (多重环带、套层或分段构件围绕它缓缓旋转、错位)
  function buildRotatingRing(rIn, rOut, halfH, segments, emitMat) {
    const dim = (rOut + 4) * 2;
    const rg = new VoxelGrid(dim, halfH * 2 + 4, dim, -(rOut + 4), -(halfH + 2), -(rOut + 4));
    for (let iz = 0; iz < dim; iz++) {
      const z = iz - (rOut + 4);
      for (let iy = 0; iy < halfH * 2 + 4; iy++) {
        const y = iy - (halfH + 2);
        for (let ix = 0; ix < dim; ix++) {
          const x = ix - (rOut + 4);
          const r = Math.hypot(x, z);
          if (r < rIn || r > rOut || Math.abs(y) > halfH) continue;
          const ang = Math.atan2(z, x) + Math.PI; // 0..2PI
          const segPhase = (ang / (Math.PI * 2)) * segments;
          const frac = segPhase - Math.floor(segPhase);
          // Leave tuning-fork gaps between ring segments!
          if (frac < 0.14) continue;
          if (frac < 0.22 || frac > 0.92) {
            rg.set(x, y, z, MAT.BRONZE_TRIM);
          } else if (r <= rIn + 1.5 && Math.abs(y) <= 2) {
            rg.set(x, y, z, emitMat, EMIT_GROUP.PULSE_FLOW);
          } else if (Math.abs(y) === halfH) {
            rg.set(x, y, z, MAT.DARK_MECH);
          } else {
            rg.set(x, y, z, MAT.HULL_LIGHT);
          }
        }
      }
    }
    const rBufs = rg.buildBuffers();
    return {
      opaque: rBufs.opaque.finalize(),
      glass: rBufs.glass.finalize(),
    };
  }

  const ringInner = buildRotatingRing(28, 34, 6, 4, MAT.EMIT_CYAN);
  const ringMid = buildRotatingRing(38, 45, 5, 6, MAT.EMIT_AMBER);
  const ringOuter = buildRotatingRing(49, 56, 4, 3, MAT.EMIT_CYAN);

  const meshes = b.finalize();
  return {
    opaque: meshes.opaque,
    glass: meshes.glass,
    rings: [ringInner, ringMid, ringOuter],
  };
}

// ---------------------------------------------------------------------------
// 4. Energy Loading & Conduit Corridor (能量装填与导能长廊: 376 long x 108 wide x 76 tall)
//    Local space: Z: -188..+188, X: -56..+56, Y: -38..+38, terminating in Wide Focal Chamber at +Z!
// ---------------------------------------------------------------------------
export function buildEnergyCorridorModel() {
  const b = new SteppedVoxelBuilder(26000);

  // Outer corridor floor, ceiling, and side backing walls (Z: -188..+140)
  b.box(-56, -38, -188, 56, -32, 142, MAT.DARK_STRUCT);
  b.box(-56, 32, -188, 56, 38, 142, MAT.DARK_STRUCT);
  b.symBoxX(50, -32, -188, 56, 32, 142, MAT.DARK_STRUCT);

  // Central sunken energy river channel along the floor (X: -12..+12, Y: -33..-27)
  b.symBoxX(12, -32, -186, 22, -26, 144, MAT.HULL_MID);
  b.box(-10, -32, -186, 10, -30, 150, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.PULSE_FLOW);
  b.box(-11, -28, -184, 11, -27, 146, MAT.GLASS_CYAN);

  // Twin Lateral Energy Rail Troughs where Glowing Energy Blocks advance! (X: +-25, Y: -8..+4)
  b.symBoxX(20, -12, -184, 32, -8, 152, MAT.DARK_MECH);
  b.symBoxX(20, 4, -184, 32, 8, 152, MAT.DARK_MECH);
  b.symBoxX(22, -9, -184, 28, -8, 152, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.AMBIENT);

  // Overhead Suspended Tuning-Fork Conduit Rails (悬置导能构件, Y: +16..+32)
  b.symBoxX(8, 20, -184, 16, 28, 150, MAT.HULL_MID);
  b.symBoxX(10, 17, -184, 14, 20, 150, MAT.BRONZE_TRIM);
  b.symBoxX(11, 15, -184, 13, 17, 150, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.PULSE_FLOW);

  // 8 Monumental Repeating Portal Frame Bays & Towering Loader Pillars (Z: -168..+112, step 40)
  const clampZPositions = [];
  for (let bay = 0; bay < 8; bay++) {
    const fz = -168 + bay * 40;
    clampZPositions.push(fz + 20);

    // Massive Portal Frame Arch spanning across the corridor (粗大的框架跨间向远处连续后退)
    // Leaves central X: -19..+19, Y: -25..+16 completely open for camera fly-through!
    b.symBoxX(19, -32, fz - 5, 34, 32, fz + 5, MAT.HULL_LIGHT);
    b.box(-34, 22, fz - 5, 34, 32, fz + 5, MAT.HULL_LIGHT);
    b.box(-26, -32, fz - 5, 26, -24, fz + 5, MAT.HULL_MID);
    // Bronze rim collars close to camera path (近处的口沿和连接结构大到从镜头旁擦过!)
    b.symBoxX(17, -22, fz - 3, 20, 18, fz + 3, MAT.BRONZE_TRIM);
    // Vertical streaming energy conduits connecting upper and lower layers!
    b.symBoxX(33, -28, fz - 2, 36, 28, fz + 2, MAT.EMIT_CYAN, 1.0, EMIT_GROUP.PULSE_FLOW);

    // Towering Lateral Energy Loader Apparatus between frames (高大的装填装置: 厚重外构架、深色夹层与内部亮核)
    const lz0 = fz + 7;
    const lz1 = fz + 33;
    // Heavy titanium outer frame
    b.symBoxX(34, -28, lz0, 49, -16, lz1, MAT.HULL_LIGHT);
    b.symBoxX(34, 14, lz0, 49, 28, lz1, MAT.HULL_LIGHT);
    // Dark obsidian interlayer
    b.symBoxX(36, -16, lz0 + 2, 48, 14, lz1 - 2, MAT.DARK_MECH);
    // Blazing inner core visible through stepped vertical slots!
    b.symBoxX(38, -12, lz0 + 6, 44, 10, lz1 - 6, bay % 2 === 0 ? MAT.EMIT_CYAN : MAT.EMIT_AMBER, 1.0, EMIT_GROUP.PULSE_FLOW);
    b.symBoxX(35, -10, lz0 + 8, 37, 8, lz1 - 8, MAT.GLASS_CYAN);
  }

  // Far-End Wide Luminous Focal Chamber (尽头更宽阔的发光腔口: Z: +140..+204, X: -68..+68, Y: -44..+46)
  b.box(-70, -46, 140, 70, -38, 204, MAT.DARK_STRUCT);
  b.box(-70, 38, 140, 70, 46, 204, MAT.DARK_STRUCT);
  b.symBoxX(62, -40, 140, 70, 40, 204, MAT.DARK_STRUCT);
  b.box(-70, -44, 198, 70, 44, 206, MAT.DARK_MECH);

  // Concentric stepped prismatic accumulator rings expanding and blazing at Z: +154..+196
  const ringZs = [152, 166, 180, 192];
  for (let ri = 0; ri < ringZs.length; ri++) {
    const rz = ringZs[ri];
    const rIn = 26 - ri * 4;
    const rOut = 54 - ri * 5;
    b.extrudeRasterXY(-60, -42, 120, 84, rz, rz + 8, (x, y) => {
      const r = Math.hypot(x * 0.85, y * 1.1);
      if (r < rIn) return ri === 3 ? { mat: MAT.EMIT_WHITE_CYAN, group: EMIT_GROUP.PULSE_FLOW } : null;
      if (r <= rIn + 3) {
        return { mat: ri % 2 === 0 ? MAT.EMIT_WHITE_CYAN : MAT.EMIT_AMBER, group: EMIT_GROUP.PULSE_FLOW };
      }
      if (r <= rIn + 7) return MAT.BRONZE_TRIM;
      if (r <= rOut) return MAT.HULL_LIGHT;
      return null;
    });
  }

  const meshes = b.finalize();
  return {
    opaque: meshes.opaque,
    glass: meshes.glass,
    clampZPositions,
  };
}

// Advancing Glowing Voxel Energy Block (槽列中分批前进的能量光块)
export function buildEnergyBlockModel() {
  const g = new VoxelGrid(8, 10, 14, -4, -5, -7);
  // Dark containment end-caps
  g.fillBox(-3, -4, -6, 3, 4, -4, MAT.BRONZE_TRIM);
  g.fillBox(-3, -4, 4, 3, 4, 6, MAT.BRONZE_TRIM);
  // Blazing voxel energy core + translucent crystal jacket
  g.fillBox(-2, -3, -4, 2, 3, 4, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.PULSE_FLOW);
  g.symFillBoxX(2, -2, -3, 3, 2, 3, MAT.EMIT_AMBER, EMIT_GROUP.PULSE_FLOW);
  g.fillBox(-3, -4, -3, 3, 4, 3, MAT.GLASS_CYAN);
  // Re-assert inner core inside glass
  g.fillBox(-2, -3, -3, 2, 3, 3, MAT.EMIT_WHITE_CYAN, EMIT_GROUP.PULSE_FLOW);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
  };
}

// Abstract Opening & Closing Mechanical Loader Clamp Jaw (缓慢合拢、分开的抽象机械构件)
export function buildLoaderClampModel() {
  const g = new VoxelGrid(16, 22, 12, -8, -11, -6);
  // Heavy C-shaped stepped jaw (built facing -X toward corridor center)
  g.fillBox(-2, -10, -5, 7, 10, 5, MAT.HULL_MID);
  g.fillBox(2, -8, -4, 8, 8, 4, MAT.DARK_MECH);
  // Upper & lower tuning-fork clamp claws reaching inward (-X)
  g.fillBox(-7, 5, -4, 0, 9, 4, MAT.HULL_LIGHT);
  g.fillBox(-7, -9, -4, 0, -5, 4, MAT.HULL_LIGHT);
  g.fillBox(-8, 4, -3, -5, 7, 3, MAT.BRONZE_TRIM);
  g.fillBox(-8, -7, -3, -5, -4, 3, MAT.BRONZE_TRIM);
  // Inner contact energy pads
  g.fillBox(-7, 3, -2, -4, 4, 2, MAT.EMIT_AMBER, EMIT_GROUP.PULSE_FLOW);
  g.fillBox(-7, -4, -2, -4, -3, 2, MAT.EMIT_AMBER, EMIT_GROUP.PULSE_FLOW);

  const bufs = g.buildBuffers();
  return {
    opaque: bufs.opaque.finalize(),
    glass: bufs.glass.finalize(),
  };
}
