/**
 * Pure 1.0-unit integer voxel builders for all 4 monumental Flagship Interior Spaces:
 *   1. Through-Hangar (贯通式小艇机库): 350L x 88W x 52H, aligned inside flagship starboard hull!
 *   2. Bridge Command Hall (宽阔舰桥): 132W x 132D x 62H, live fleet outside panoramic +Z window!
 *   3. Power Core Atrium (动力核心中庭): 250W x 250H x 250D, 6 concentric deck tiers + 4 rotating rings + glowing lattice!
 *   4. Energy Loading & Conduit Gallery (能量装填与导能长廊): 380L x 104W x 72H, marching energy slugs + moving clamps!
 *
 * Strictly NO humans or humanoid robots — only abstract monumental geometric mechanical assemblies!
 */

import { VoxelVolume } from './voxelEngine.js';
import { MAT } from './materials.js';

/**
 * 1) THROUGH-HANGAR — exact flagship starboard bay coordinates!
 * World coords relative to flagship: x: 96..188, y: -22..30, z: -150..200 (length = 350 ≈ 1/3 flagship!).
 * Returns { mesh, armMesh, parkedShuttles:[{pos, yaw}], guideZRange }
 */
export function buildThroughHangar() {
  const v = new VoxelVolume({ mirrorX: false });

  const xMin = 96, xMax = 186;
  const yBot = -22, yTop = 30;
  const zMin = -150, zMax = 200;

  // Floor deck (brushed dark slate with glowing amber launch runway strips!)
  v.fillBox(xMin, yBot, zMin, xMax, yBot + 1, zMax, MAT.DECK_FLOOR);
  // Subtle recessed pale deck spine
  v.fillBox(132, yBot + 1, zMin + 10, 150, yBot + 1, zMax - 6, MAT.DECK_LIGHT);
  // Parallel amber launch guide chevron strips marching straight toward outer & inner mouths
  for (let z = zMin + 14; z < zMax - 12; z += 18) {
    v.fillBox(126, yBot + 1, z, 128, yBot + 1, z + 10, MAT.EMIT_AMBER);
    v.fillBox(154, yBot + 1, z, 156, yBot + 1, z + 10, MAT.EMIT_AMBER);
    // Transverse cyan guide pips along central runway
    v.fillBox(138, yBot + 1, z + 4, 144, yBot + 1, z + 6, MAT.EMIT_CYAN);
  }

  // Ceiling ribs & glowing recessed bay light strips
  for (let z = zMin + 12; z <= zMax - 12; z += 36) {
    v.fillBox(xMin, yTop - 3, z, xMax - 2, yTop, z + 7, MAT.FRAME_BASALT);
    v.fillBox(xMin + 8, yTop - 4, z + 1, xMax - 10, yTop - 3, z + 3, MAT.EMIT_WHITE);
  }

  // 3 Colossal overhead spanning gantry bridges dividing hangar depth into dramatic layered bays!
  const gantries = [-72, 24, 120];
  for (const gz of gantries) {
    v.fillBox(xMin, 15, gz, xMax - 4, 21, gz + 12, MAT.FRAME_STEEL);
    v.fillBox(xMin, 14, gz, xMax - 4, 15, gz + 2, MAT.TRIM_BRONZE);
    v.fillBox(xMin, 21, gz, xMax - 4, 22, gz + 12, MAT.HULL_DARK);
    // Illuminated amber under-bridge walkway indicators
    for (let gx = xMin + 10; gx < xMax - 12; gx += 18) {
      v.fillBox(gx, 14, gz + 5, gx + 6, 15, gz + 7, MAT.EMIT_AMBER);
    }
    // Supporting diagonal bracket piers anchoring inner side
    v.fillBox(xMin, -20, gz - 2, xMin + 6, 15, gz + 14, MAT.FRAME_BASALT);
    v.fillBox(xMin + 6, -12, gz + 2, xMin + 9, 12, gz + 10, MAT.TRIM_BRONZE);
  }

  // Inner wall (x=96..118) — 6 deep recessed Shuttle Berthing Alcoves!
  const parkedShuttles = [];
  for (let i = 0; i < 6; i++) {
    const cz = -114 + i * 52;
    // Heavy pilaster framing each alcove
    v.fillBox(xMin, yBot + 2, cz - 24, xMin + 12, yTop - 1, cz - 18, MAT.HULL_DARK);
    v.fillBox(xMin + 11, yBot + 2, cz - 24, xMin + 13, yTop - 1, cz - 22, MAT.TRIM_BRONZE);
    // Upper recessed observation mezzanine lip with glowing strip
    v.fillBox(xMin, 10, cz - 18, xMin + 9, 13, cz + 18, MAT.HULL_MID);
    v.fillBox(xMin + 8, 12, cz - 14, xMin + 9, 13, cz + 14, MAT.EMIT_CYAN);
    // Raised berth pad inside alcove
    v.fillBox(xMin + 2, yBot + 2, cz - 14, xMin + 19, yBot + 3, cz + 14, MAT.FRAME_STEEL);
    v.fillBox(xMin + 17, yBot + 2, cz - 12, xMin + 19, yBot + 3, cz + 12, MAT.EMIT_AMBER);
    // Park shuttle inside 4 of 6 alcoves (others actively launching/flying!)
    if (i !== 2 && i !== 4) {
      parkedShuttles.push({ pos: [xMin + 14, yBot + 7, cz], yaw: Math.PI * 0.5 });
    }
  }

  // Distant second inner glowing bulkhead aperture at z = -148 (dramatic visual terminus!)
  v.fillBox(xMin, yBot, zMin, xMax, yTop, zMin + 4, MAT.FRAME_BASALT);
  v.fillBox(118, yBot + 4, zMin + 2, 166, yTop - 8, zMin + 7, MAT.HULL_DARK);
  v.fillBox(122, yBot + 6, zMin + 4, 162, yTop - 11, zMin + 6, MAT.TRIM_GOLD);
  v.fillBox(126, yBot + 8, zMin + 3, 158, yTop - 14, zMin + 5, MAT.EMIT_GLASS_CYAN);
  v.fillBox(136, yBot + 14, zMin + 4, 148, yTop - 20, zMin + 6, MAT.EMIT_CYAN_BRIGHT);

  // Outer bay structural framing pillars aligned cleanly with flagship hull ribs (45-voxel wide clear openings!)
  for (const z of [-140, -85, -30, 25, 80, 135, 190]) {
    v.fillBox(xMax - 4, yBot + 2, z, xMax, yTop - 2, z + 6, MAT.HULL_DARK);
    v.fillBox(xMax - 5, yBot + 4, z + 1, xMax - 4, yTop - 4, z + 3, MAT.EMIT_AMBER);
  }

  // Separate abstract non-humanoid overhead maintenance crane/clamp arm mesh!
  const va = new VoxelVolume({ mirrorX: false });
  va.fillBox(-3, -18, -3, 3, 0, 3, MAT.ARM_MECH);
  va.fillBox(-5, -22, -4, 5, -17, 4, MAT.FRAME_BASALT);
  // Twin angular pincer rails
  va.fillBox(-8, -28, -2, -4, -18, 2, MAT.TRIM_BRONZE);
  va.fillBox(4, -28, -2, 8, -18, 2, MAT.TRIM_BRONZE);
  va.fillBox(-6, -29, -1, -5, -27, 1, MAT.EMIT_AMBER);
  va.fillBox(5, -29, -1, 6, -27, 1, MAT.EMIT_AMBER);

  return {
    mesh: v.mesh({ ao: true }),
    armMesh: va.mesh({ ao: true }),
    parkedShuttles,
    armAnchors: [
      [130, 15, -66], [156, 15, 30], [132, 15, 126],
    ],
  };
}

/**
 * 2) BRIDGE COMMAND HALL — 132W x 132D x 62H (x: -66..66, y: -20..42, z: -66..66).
 * Open panoramic +Z viewport reveals the REAL live cruising fleet outside!
 */
export function buildBridgeHall() {
  const v = new VoxelVolume({ mirrorX: true });

  const W = 66;
  const yBot = -20, yTop = 42;
  const zBack = -66, zFront = 66;

  // Wide terraced atrium floor (quiet dark slate with stepped pale walkways)
  v.fillBox(0, yBot - 2, zBack, W, yBot, zFront, MAT.DECK_FLOOR);
  // Stepped circular/octagonal dais pit surrounding central command platform
  v.fillOctRingY(0, 6, yBot, yBot + 1, 56, 36, MAT.DECK_LIGHT);
  v.fillOctRingY(0, 6, yBot + 1, yBot + 2, 24, 0, MAT.HULL_DARK);
  v.fillOctRingY(0, 6, yBot + 2, yBot + 4, 18, 0, MAT.FRAME_BASALT);
  v.fillOctRingY(0, 6, yBot + 3, yBot + 4, 19, 17, MAT.TRIM_GOLD);
  v.fillOctRingY(0, 6, yBot + 4, yBot + 5, 13, 0, MAT.DECK_LIGHT);
  // Illuminated holo projector ring recessed inside central dais!
  v.fillOctRingY(0, 6, yBot + 5, yBot + 6, 11, 7, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(0, yBot + 5, 2, 4, yBot + 6, 10, MAT.EMIT_GLASS_CYAN);
  // Floor radial guide rays leading eye straight from dais to panoramic viewport
  v.fillBox(0, yBot, 22, 2, yBot + 1, zFront - 2, MAT.EMIT_CYAN);
  v.fillBox(26, yBot, 6, 52, yBot + 1, 8, MAT.EMIT_AMBER);

  // Rear command wall (enclosed behind camera sweep)
  v.fillBox(0, yBot, zBack, W, yTop, zBack + 4, MAT.FRAME_BASALT);
  v.fillBox(0, -10, zBack + 4, 42, 28, zBack + 7, MAT.HULL_DARK);
  v.fillBox(8, 2, zBack + 7, 36, 18, zBack + 8, MAT.EMIT_GLASS_CYAN);

  // Side tiered bulkhead walls & upper mezzanine balconies (huge atrium depth!)
  v.fillBox(W - 4, yBot, zBack, W, yTop, zFront, MAT.FRAME_BASALT);
  // Lower side gallery deck + consoles
  v.fillBox(36, yBot, -54, W - 4, yBot + 4, 42, MAT.HULL_DARK);
  // Upper side mezzanine platform (y = +8..+12) wrapping along flanks
  v.fillBox(38, 8, -56, W - 4, 12, 34, MAT.HULL_MID);
  v.fillBox(38, 12, -56, 40, 14, 34, MAT.TRIM_BRONZE);
  v.fillBox(38, 10, -48, 39, 11, 28, MAT.EMIT_CYAN);

  // Rhythmic rows of glowing stepped tactical consoles on BOTH main floor & upper gallery!
  const addConsole = (cx, cy, cz, depth) => {
    v.fillBox(cx, cy, cz, cx + 6, cy + 4, cz + depth, MAT.FRAME_STEEL);
    v.fillBox(cx + 1, cy + 4, cz + 1, cx + 5, cy + 5, cz + depth - 1, MAT.HULL_DARK);
    // Glowing angled-style screen surface (stepped voxel blocks)
    v.fillBox(cx, cy + 4, cz + 2, cx + 2, cy + 6, cz + depth - 2, MAT.EMIT_CYAN);
    // Floating translucent display panel suspended cleanly above console!
    v.fillBox(cx + 1, cy + 9, cz + 2, cx + 2, cy + 14, cz + depth - 2, MAT.EMIT_GLASS_CYAN);
    v.fillBox(cx + 1, cy + 9, cz + 2, cx + 2, cy + 9, cz + depth - 2, MAT.EMIT_AMBER);
  };
  for (let cz = -38; cz <= 30; cz += 18) {
    // Lower side deck consoles
    addConsole(26, yBot + 1, cz, 12);
    // Upper mezzanine consoles
    addConsole(44, 12, cz, 11);
  }
  // Low sweeping forward helm console arc facing panoramic window
  v.fillBox(12, yBot + 1, 34, 24, yBot + 6, 42, MAT.FRAME_BASALT);
  v.fillBox(13, yBot + 6, 35, 23, yBot + 7, 41, MAT.EMIT_CYAN);
  v.fillBox(14, yBot + 10, 38, 22, yBot + 13, 39, MAT.EMIT_GLASS_AMBER);

  // Monumental sweeping split-chevron overhead arch ribs framing the colossal hall!
  for (let z = -54; z <= 54; z += 26) {
    v.fillBox(W - 12, yBot, z, W - 4, yTop, z + 6, MAT.HULL_MID);
    v.fillBox(W - 14, 18, z, W - 8, yTop, z + 6, MAT.HULL_LIGHT);
    v.fillBox(W - 15, 18, z + 1, W - 14, yTop - 6, z + 3, MAT.TRIM_BRONZE);
    // Overhead spanning arch beam across upper ceiling
    v.fillBox(0, yTop - 6, z, W - 8, yTop, z + 7, MAT.FRAME_BASALT);
    v.fillBox(10, yTop - 7, z + 2, W - 18, yTop - 6, z + 4, MAT.EMIT_WHITE);
    // Twin angled stepped corbels stepping down near centerline (echoes fleet motif!)
    v.fillBox(34, yTop - 13, z, 52, yTop - 6, z + 6, MAT.HULL_DARK);
    v.fillBox(34, yTop - 14, z + 1, 48, yTop - 13, z + 3, MAT.EMIT_CYAN);
  }
  // Solid ceiling shell above arches (leaving slight central skylight trench glow)
  v.fillBox(8, yTop, zBack, W, yTop + 3, zFront, MAT.HULL_DARK);
  v.fillBox(0, yTop + 1, zBack, 12, yTop + 3, zFront, MAT.EMIT_GLASS_CYAN);

  // PANORAMIC FRONT VIEWPORT (+Z = 66): HUGE OPEN WINDOW revealing fleet formation outside!
  // Only crisp monumental structural mullions & armored sill/header framing the vista!
  v.fillBox(0, yBot, zFront - 3, W, yBot + 6, zFront + 2, MAT.HULL_DARK);
  v.fillBox(0, yBot + 6, zFront - 2, W, yBot + 7, zFront + 1, MAT.TRIM_GOLD);
  v.fillBox(0, yTop - 9, zFront - 3, W, yTop, zFront + 2, MAT.HULL_DARK);
  // Crisp slender forward angled mullions (leaving 80%+ clear panoramic sightline!)
  v.fillBox(36, yBot + 6, zFront - 2, 41, yTop - 9, zFront + 2, MAT.FRAME_STEEL);
  v.fillBox(36, yBot + 6, zFront - 1, 37, yTop - 9, zFront, MAT.TRIM_BRONZE);
  v.fillBox(60, yBot + 6, zFront - 2, 66, yTop - 9, zFront + 2, MAT.FRAME_BASALT);

  return {
    mesh: v.mesh({ ao: true }),
    holoOrigin: [0, -14, 6],
  };
}

/**
 * 3) POWER CORE ATRIUM — 250W x 250H x 250D (x:-125..125, y:-125..125, z:-125..125).
 * Monumental vertical cathedral reactor hall with 6 concentric wide-gapped deck tiers,
 * 8 giant diagonal buttress pylons, central breathing voxel crystal core,
 * and 4 separate counter-rotating segmented halo ring meshes!
 */
export function buildPowerCoreAtrium() {
  const v = new VoxelVolume({ mirrorX: true });
  const R = 122;

  // Outer colossal architectural containment walls (250x250x250) — clean crisp faces!
  v.fillBox(R - 4, -125, -R, R + 4, 125, R, MAT.FRAME_BASALT);
  v.fillBox(0, -125, R - 4, R, 125, R + 4, MAT.FRAME_BASALT);
  v.fillBox(0, -125, -R - 4, R, 125, -R + 4, MAT.FRAME_BASALT);
  // Corner chamfered colossal pilasters (45-deg octagonal monumentality!)
  for (const sz of [-1, 1]) {
    const pz = sz * (R - 22);
    v.fillBox(R - 36, -124, pz - 16, R, 124, pz + 16, MAT.HULL_DARK);
    v.fillBox(R - 37, -120, pz - 4, R - 35, 120, pz + 4, MAT.EMIT_CYAN);
  }
  // Vertical structural pilasters mid-wall
  v.fillBox(R - 8, -124, -44, R - 3, 124, -34, MAT.HULL_DARK);
  v.fillBox(R - 8, -124,  34, R - 3, 124,  44, MAT.HULL_DARK);
  v.fillBox(R - 9, -120, -40, R - 8, 120, -38, MAT.EMIT_CYAN);
  v.fillBox(R - 9, -120,  38, R - 8, 120,  40, MAT.EMIT_CYAN);

  // 6 Wide-Gapped Concentric Deck Tiers (leaving massive open air shafts around central core!)
  const levels = [-96, -58, -20, 18, 56, 94];
  for (let i = 0; i < levels.length; i++) {
    const ly = levels[i];
    const inner = (i % 2 === 0) ? 88 : 96;
    const glowMat = i % 2 === 0 ? MAT.EMIT_CYAN : MAT.EMIT_AMBER;
    // East balcony slab
    v.fillBox(inner, ly, -R, R, ly + 4, R, MAT.HULL_MID);
    v.fillBox(inner, ly + 4, -R, inner + 3, ly + 5, R, MAT.TRIM_BRONZE);
    v.fillBox(inner, ly - 1, -R + 8, inner + 3, ly, R - 8, glowMat);
    // North & South balcony slabs
    for (const sz of [-1, 1]) {
      const z0 = sz > 0 ? inner : -R;
      const z1 = sz > 0 ? R : -inner;
      const zEdge = sz > 0 ? inner : inner * -1 - 3;
      v.fillBox(0, ly, z0, inner, ly + 4, z1, MAT.HULL_MID);
      v.fillBox(0, ly + 4, zEdge, inner, ly + 5, zEdge + 3, MAT.TRIM_BRONZE);
      v.fillBox(0, ly - 1, sz > 0 ? inner : -inner - 3, inner, ly, sz > 0 ? inner + 3 : -inner, glowMat);
    }
  }

  // 8 Colossal Stepped Diagonal Buttress Pylons plunging from outer walls into reactor containment collars!
  const braceAngles = [Math.PI * 0.16, Math.PI * 0.36, -Math.PI * 0.16, -Math.PI * 0.36];
  for (const ang of braceAngles) {
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    for (const dirY of [-1, 1]) {
      for (let s = 0; s < 8; s++) {
        const t = s / 7;
        const rr = 34 + t * (R - 40);
        const yy = dirY * (44 + t * 56);
        const bx = Math.round(cosA * rr);
        const bz = Math.round(sinA * rr);
        v.fillBox(bx - 6, yy - 6, bz - 6, bx + 6, yy + 6, bz + 6, s % 2 === 0 ? MAT.HULL_LIGHT : MAT.FRAME_STEEL);
        v.fillBox(bx - 2, yy - 7, bz - 2, bx + 2, yy - 6, bz + 2, MAT.EMIT_CYAN);
      }
    }
    // Horizontal radial catwalk bridges at y = -20 reaching toward core ring
    for (let s = 0; s < 4; s++) {
      const rr = 58 + s * 16;
      const bx = Math.round(cosA * rr);
      const bz = Math.round(sinA * rr);
      v.fillBox(bx - 5, -20, bz - 5, bx + 5, -17, bz + 5, MAT.HULL_DARK);
    }
  }

  // Upper & lower monumental containment crown domes / wells
  v.fillBox(0, -125, -42, 42, -116, 42, MAT.FRAME_BASALT);
  v.fillBox(0, 116, -42, 42, 125, 42, MAT.FRAME_BASALT);
  v.fillBox(0, -118, -24, 24, -114, 24, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(0, 114, -24, 24, 118, 24, MAT.EMIT_CYAN_BRIGHT);

  // CENTRAL BREATHING VOXEL REACTOR CORE (height ~220 voxels!)
  // Clean crisp faceted stepped core column — ultra-fast meshing & razor-sharp silhouette!
  v.fillBox(0, -116, -12, 12, 116, 12, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(0, -104, -18, 18, 104, 18, MAT.EMIT_GLASS_CYAN);
  // Alternating vertical luminous amber containment pulse bands
  for (let y = -90; y <= 90; y += 30) {
    v.fillBox(0, y, -22, 22, y + 6, 22, MAT.EMIT_GLASS_AMBER);
    v.fillBox(0, y + 10, -24, 24, y + 14, 24, MAT.TRIM_GOLD);
  }
  // Outer heavy basalt/bronze cage spine fins surrounding core
  for (const sz of [-1, 1]) {
    const fz = sz * 24;
    v.fillBox(20, -112, fz - 4, 28, 112, fz + 4, MAT.FRAME_BASALT);
    v.fillBox(19, -40, fz - 5, 29, 40, fz + 5, MAT.HULL_LIGHT);
    v.fillBox(22, -108, fz - 1, 25, 108, fz + 1, MAT.TRIM_BRONZE);
  }

  // Build 4 SEPARATE COUNTER-ROTATING SEGMENTED HALO RING MESHES (clean blocks!)
  const buildRing = (rOut, rIn, thick, gapMod, accentMat) => {
    const vr = new VoxelVolume({ mirrorX: false });
    const segs = 16;
    const hw = Math.max(4, Math.round((rOut - rIn) * 0.65));
    const rm = (rOut + rIn) * 0.5;
    for (let i = 0; i < segs; i++) {
      if (i % gapMod === 0) continue;
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const px = Math.round(ca * rm);
      const pz = Math.round(sa * rm);
      vr.fillBox(px - hw, -thick, pz - hw, px + hw, thick, pz + hw, (i % 2 === 0) ? MAT.HULL_LIGHT : MAT.FRAME_STEEL);
      const ax = Math.round(ca * rIn);
      const az = Math.round(sa * rIn);
      vr.fillBox(ax - 2, -thick * 0.5, az - 2, ax + 2, thick * 0.5, az + 2, accentMat);
    }
    return vr.mesh({ ao: true });
  };

  const rings = [
    { mesh: buildRing(36, 29, 3, 4, MAT.EMIT_CYAN_BRIGHT), y: 18,  speed: 0.28, tiltX: 0.12, tiltZ: 0.06 },
    { mesh: buildRing(47, 40, 4, 6, MAT.EMIT_AMBER_HOT),   y: -16, speed: -0.22, tiltX: -0.15, tiltZ: 0.08 },
    { mesh: buildRing(57, 50, 3, 4, MAT.EMIT_CYAN),        y: 48,  speed: 0.16, tiltX: 0.07, tiltZ: -0.10 },
    { mesh: buildRing(64, 56, 4, 5, MAT.TRIM_GOLD),        y: -48, speed: -0.18, tiltX: 0.09, tiltZ: 0.06 },
  ];

  return {
    mesh: v.mesh({ ao: true }),
    rings,
  };
}

/**
 * 4) ENERGY LOADING & CONDUIT GALLERY — 380L x 104W x 72H (x:-52..52, y:-32..40, z:-190..190).
 * Repeating stepped chevron frame bays, towering weapon capacitor racks,
 * animated traveling energy slugs, rhythmic abstract clamp shutters, glowing cannon maw at +Z!
 */
export function buildConduitGallery() {
  const v = new VoxelVolume({ mirrorX: true });
  const W = 52;
  const yBot = -32, yTop = 40;
  const zMin = -190, zMax = 190;

  // Enclosed dark floor & ceiling spine with continuous glowing conduit rails
  v.fillBox(0, yBot - 2, zMin, W, yBot, zMax, MAT.DECK_FLOOR);
  v.fillBox(0, yTop, zMin, W, yTop + 3, zMax, MAT.FRAME_BASALT);
  v.fillBox(0, yBot, zMin, 4, yBot + 1, zMax, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(14, yBot, zMin, 17, yBot + 2, zMax, MAT.FRAME_STEEL);
  v.fillBox(15, yBot + 2, zMin, 16, yBot + 3, zMax, MAT.EMIT_AMBER);
  v.fillBox(0, yTop - 3, zMin, 4, yTop, zMax, MAT.EMIT_CYAN);
  v.fillBox(14, yTop - 4, zMin, 18, yTop, zMax, MAT.FRAME_STEEL);

  // Outer gallery containment walls behind racks
  v.fillBox(W - 2, yBot, zMin, W, yTop, zMax, MAT.FRAME_BASALT);

  // 9 Colossal Repeating Stepped Chevron Frame Bays marching along Z toward the glowing chamber!
  for (let z = -172; z <= 164; z += 42) {
    // Heavy perimeter frame arch
    v.fillBox(W - 14, yBot, z, W, yTop, z + 10, MAT.HULL_MID);
    v.fillBox(W - 16, -6, z + 2, W - 12, 16, z + 8, MAT.TRIM_BRONZE);
    v.fillBox(W - 17, 16, z, W - 10, yTop, z + 10, MAT.HULL_LIGHT);
    // Overhead inward-stepping chevron crown
    v.fillBox(20, yTop - 10, z, W - 10, yTop, z + 10, MAT.HULL_DARK);
    v.fillBox(22, yTop - 11, z + 2, W - 12, yTop - 10, z + 5, MAT.EMIT_CYAN);

    // Tall vertical weapon loading capacitor towers tucked neatly inside every bay!
    if (z < 155) {
      const tz = z + 21;
      v.fillBox(28, yBot + 1, tz - 8, 46, yTop - 6, tz + 8, MAT.FRAME_BASALT);
      v.fillBox(26, yBot + 2, tz - 6, 29, yTop - 8, tz + 6, MAT.HULL_DARK);
      // Repeating glowing cyan energy slots up each tall loading column
      for (let sy = yBot + 6; sy <= yTop - 14; sy += 9) {
        v.fillBox(25, sy, tz - 4, 28, sy + 4, tz + 4, (sy % 18 === 0) ? MAT.EMIT_CYAN_BRIGHT : MAT.EMIT_CYAN);
      }
      // Bronze clamp brackets
      v.fillBox(24, 0, tz - 9, 32, 6, tz + 9, MAT.TRIM_BRONZE);
    }
  }

  // Far End: COLOSSAL GLOWING MAIN CANNON FIRING CHAMBER APERTURE (z = +186)
  v.fillBox(0, yBot, zMax - 4, W, yTop, zMax + 4, MAT.FRAME_BASALT);
  v.fillBox(0, yBot + 6, zMax - 6, 28, yTop - 8, zMax - 2, MAT.HULL_DARK);
  v.fillBox(0, yBot + 10, zMax - 5, 22, yTop - 12, zMax - 1, MAT.TRIM_GOLD);
  v.fillBox(0, yBot + 14, zMax - 7, 17, yTop - 16, zMax - 3, MAT.EMIT_CYAN_BRIGHT);
  v.fillBox(0, yBot + 22, zMax - 8, 9, yTop - 24, zMax - 4, MAT.EMIT_WHITE);

  // Separate animated GLOWING ENERGY SLUG BLOCK mesh (marches in batches down conduit rail!)
  const vs = new VoxelVolume({ mirrorX: false });
  vs.fillBox(-4, -3, -9, 4, 3, 9, MAT.EMIT_GLASS_CYAN);
  vs.fillBox(-2, -1, -7, 2, 1, 7, MAT.EMIT_CYAN_BRIGHT);
  vs.fillBox(-5, -4, -3, 5, 4, 3, MAT.TRIM_GOLD);

  // Separate animated ABSTRACT COMPRESSION CLAMP / SHUTTER mesh (closes & opens rhythmically!)
  const vc = new VoxelVolume({ mirrorX: false });
  vc.fillBox(-4, -14, -4, 4, 14, 4, MAT.ARM_MECH);
  vc.fillBox(-6, -10, -3, -4, 10, 3, MAT.HULL_LIGHT);
  vc.fillBox(-7, -3, -2, -6, 3, 2, MAT.EMIT_AMBER_HOT);

  return {
    mesh: v.mesh({ ao: true }),
    slugMesh: vs.mesh({ ao: false }),
    clampMesh: vc.mesh({ ao: true }),
    clampZs: [-120, -36, 48, 132],
  };
}
