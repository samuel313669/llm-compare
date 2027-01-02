/**
 * SkyVoyager — Deterministic Procedural Terrain Heightfield & Collision Math
 *
 * `getTerrainHeight(x, z)` is the single source of truth used identically by:
 *   1. Terrain 3D mesh generation (world.js)
 *   2. Exact ground/mountain collision & runway touchdown physics (flightPhysics.js)
 *   3. Tree/prop placement & Golden Ring safe elevation validation
 */

import { WORLD, RUNWAY, ISLANDS, RING_WAYPOINTS, RING_CONFIG } from './config.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Layered multi-octave trigonometric pseudo-noise (continuous, C∞ smooth, fast, deterministic).
 * Returns value roughly in [-1, 1].
 */
export function fbmSin(x, z) {
  // Octave 1 — broad island shaping
  const n1 =
    Math.sin(x * 0.0052 + 0.4) * Math.cos(z * 0.0049 - 0.7) * 0.50 +
    Math.sin((x * 0.0038 + z * 0.0044) + 1.3) * 0.30;

  // Octave 2 — rolling hills & ridges
  const n2 =
    Math.sin(x * 0.0137 - z * 0.0119 + 2.1) * 0.28 +
    Math.cos(x * 0.0163 + z * 0.0141 - 0.8) * 0.22;

  // Octave 3 — craggy rocky slopes
  const n3 =
    Math.sin(x * 0.031 + z * 0.027 + 0.6) * 0.12 +
    Math.cos(x * 0.037 - z * 0.029 + 1.9) * 0.09;

  // Octave 4 — crisp low-poly micro-relief
  const n4 = Math.sin(x * 0.071 + z * 0.063) * 0.045;

  return clamp((n1 + n2 + n3 + n4) * 0.75, -1.15, 1.15);
}

/**
 * Ridged multi-sine noise for sharp alpine mountain peaks.
 * Returns value in [0, 1].
 */
export function ridgedNoise(x, z) {
  const a = 1 - Math.abs(Math.sin(x * 0.011 + z * 0.009 + 0.5));
  const b = 1 - Math.abs(Math.cos(x * 0.019 - z * 0.017 + 1.7));
  return (a * a * 0.65 + b * b * 0.35);
}

/**
 * Signed distance from the paved runway deck + shoulders.
 * Returns 0 inside the flat runway/shoulder rectangle, >0 outside.
 */
export function getRunwayDistance(x, z) {
  const halfW = RUNWAY.shoulderWidth * 0.5;
  const halfL = RUNWAY.length * 0.5 + 14; // small flat overrun pad at both thresholds
  const dx = Math.max(0, Math.abs(x - RUNWAY.centerX) - halfW);
  const dz = Math.max(0, Math.abs(z - RUNWAY.centerZ) - halfL);
  return Math.hypot(dx, dz);
}

/**
 * Returns true if (x, z) is directly on the paved runway surface (for wheel friction & landing checks).
 */
export function isOnRunway(x, z, margin = 2.0) {
  const halfW = RUNWAY.width * 0.5 + margin;
  const halfL = RUNWAY.length * 0.5 + margin;
  return (
    Math.abs(x - RUNWAY.centerX) <= halfW &&
    Math.abs(z - RUNWAY.centerZ) <= halfL
  );
}

/**
 * Returns true if (x, z) is within the runway clearway / flat apron zone (no trees or rocks).
 */
export function isInRunwayClearZone(x, z) {
  return getRunwayDistance(x, z) < 42;
}

/**
 * Compute natural island height BEFORE runway flattening.
 */
function computeNaturalHeight(x, z) {
  let maxIslandContribution = -18; // Deep ocean seabed default
  const detail = fbmSin(x, z);
  const ridge = ridgedNoise(x, z);

  for (let i = 0; i < ISLANDS.length; i++) {
    const isl = ISLANDS[i];
    // Warp domain slightly so island coastlines look organic, not pure ellipses
    const warpX = Math.sin(z * 0.0065 + i * 1.7) * 38 + Math.cos(x * 0.008 - i) * 22;
    const warpZ = Math.cos(x * 0.0061 + i * 2.3) * 38 + Math.sin(z * 0.007 + i) * 22;

    const nx = (x - isl.x + warpX) / isl.radiusX;
    const nz = (z - isl.z + warpZ) / isl.radiusZ;
    const r = Math.hypot(nx, nz);

    if (r < 1.38) {
      // Smooth bell falloff from center to seabed
      const falloff = 1 - smoothstep(0.06, 1.18, r);
      const sharpPeak = Math.pow(Math.max(0, 1 - r * 0.92), isl.hasSnow ? 2.15 : 1.55);

      let h = -18 + (18 + isl.peakHeight * (0.48 * falloff + 0.52 * sharpPeak));
      // Add organic hills and mountain ridges weighted by how far inland we are
      const inland = smoothstep(0.15, 0.85, falloff);
      h += detail * (16 + isl.peakHeight * 0.16) * inland;
      if (isl.hasSnow) {
        h += (ridge - 0.35) * 42 * sharpPeak;
      }

      if (h > maxIslandContribution) {
        maxIslandContribution = h;
      }
    }
  }

  // Carve a clean dramatic mountain canyon between Frostspire West (-175,-1080) and East (275,-1100)
  // centered around x = 52, z = -1090 so the player can thrillingly thread through the pass!
  const canyonDx = (x - 52) / 115;
  const canyonDz = (z + 1090) / 310;
  const canyonDist = Math.hypot(canyonDx, canyonDz);
  if (canyonDist < 1.15) {
    const carveFactor = 1 - smoothstep(0.2, 1.15, canyonDist);
    // Keep canyon floor scenic (~24m above water) with towering walls flanking it
    const canyonFloor = 22 + detail * 6;
    if (maxIslandContribution > canyonFloor) {
      maxIslandContribution = maxIslandContribution * (1 - carveFactor * 0.82) + canyonFloor * (carveFactor * 0.82);
    }
  }

  // Add subtle seabed ripple below water
  if (maxIslandContribution < -2) {
    maxIslandContribution += detail * 2.5;
  }

  return maxIslandContribution;
}

/**
 * Exact procedural terrain elevation at world coordinates (x, z).
 * Guarantees:
 *   - Strictly RUNWAY.elevation inside the runway & shoulder footprint.
 *   - Clear open approach corridors off both north (z < -220) and south (z > +180) thresholds.
 *   - Smooth natural blending with Emerald Haven main island.
 */
export function getTerrainHeight(x, z) {
  let h = computeNaturalHeight(x, z);

  // Runway coastal terrace: elevate eastern beachfront smoothly to RUNWAY.elevation
  const rDist = getRunwayDistance(x, z);
  if (rDist < RUNWAY.blendMargin) {
    const t = smoothstep(0, RUNWAY.blendMargin, rDist);
    // Strictly flat at RUNWAY.elevation when rDist === 0 (t === 0)
    h = RUNWAY.elevation * (1 - t) + h * t;
  }

  // Clear approach corridors beyond north (z < -235) and south (z > 195) ends of runway
  // so landing/takeoff slopes gently down to beach & sea with zero obstacles!
  if (Math.abs(x - RUNWAY.centerX) < 95) {
    const northApproach = z < -235 && z > -520;
    const southApproach = z > 195 && z < 460;
    if (northApproach || southApproach) {
      const distPastPad = northApproach ? (-235 - z) : (z - 195);
      const lateralT = 1 - smoothstep(32, 95, Math.abs(x - RUNWAY.centerX));
      const dropT = smoothstep(0, 140, distPastPad);
      const maxAllowed = RUNWAY.elevation * (1 - dropT) - 6 * dropT;
      if (h > maxAllowed) {
        h = h * (1 - lateralT) + maxAllowed * lateralT;
      }
    }
  }

  return h;
}

/**
 * Compute surface normal via central finite differences (useful for shading & tree placement).
 */
export function getTerrainNormal(x, z, eps = 2.0) {
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

/**
 * Classify terrain biome & stylized low-poly RGB color ([0..1]) for a given (x, z, y).
 */
export function getTerrainBiome(x, z, y = getTerrainHeight(x, z)) {
  if (isOnRunway(x, z, 10)) {
    return { biome: 'runway-apron', r: 0.42, g: 0.58, b: 0.34 };
  }
  if (y < -4.5) {
    return { biome: 'deep-seabed', r: 0.08, g: 0.25, b: 0.42 };
  }
  if (y < 0.8) {
    return { biome: 'shallows', r: 0.24, g: 0.62, b: 0.68 };
  }
  if (y < 6.8) {
    // Warm sunlit beach sand
    return { biome: 'beach', r: 0.89, g: 0.82, b: 0.59 };
  }

  const normal = getTerrainNormal(x, z, 4.0);
  const slope = 1 - normal.y; // 0 = flat, higher = steeper cliff

  if (y > 142) {
    // Crisp sunlit snow-capped alpine peaks!
    const snowMix = smoothstep(142, 165, y);
    return {
      biome: 'snow',
      r: 0.56 * (1 - snowMix) + 0.95 * snowMix,
      g: 0.59 * (1 - snowMix) + 0.97 * snowMix,
      b: 0.63 * (1 - snowMix) + 1.00 * snowMix,
    };
  }

  if (slope > 0.27 || y > 105) {
    // Rocky mountain cliffs & granite ridges
    const rockTint = 0.46 + (fbmSin(x * 1.4, z * 1.4) * 0.06);
    return { biome: 'rock', r: rockTint, g: rockTint * 0.98, b: rockTint * 0.94 };
  }

  if (y > 46) {
    // Rich upland pine/emerald highland
    return { biome: 'highland', r: 0.20, g: 0.50, b: 0.27 };
  }

  // Lush vibrant island meadow grass
  const shade = fbmSin(x * 0.8, z * 0.8) * 0.05;
  return {
    biome: 'meadow',
    r: clamp(0.28 + shade, 0.18, 0.42),
    g: clamp(0.64 + shade, 0.48, 0.76),
    b: clamp(0.28 + shade * 0.5, 0.18, 0.38),
  };
}

/**
 * Generate the validated golden ring course with guaranteed terrain/sea clearance.
 */
export function buildRingCourse() {
  return RING_WAYPOINTS.map((wp, idx) => {
    // Sample center and perimeter around the ring to ensure zero terrain clipping
    const samples = [
      getTerrainHeight(wp.x, wp.z),
      getTerrainHeight(wp.x + RING_CONFIG.radius, wp.z),
      getTerrainHeight(wp.x - RING_CONFIG.radius, wp.z),
      getTerrainHeight(wp.x, wp.z + RING_CONFIG.radius),
      getTerrainHeight(wp.x, wp.z - RING_CONFIG.radius),
    ];
    const maxGround = Math.max(WORLD.SEA_LEVEL, ...samples);
    const safeY = Math.max(wp.alt, maxGround + RING_CONFIG.minGroundClearance);

    return {
      id: idx + 1,
      x: wp.x,
      y: Math.round(safeY * 10) / 10,
      z: wp.z,
      yawRad: (wp.yawDeg * Math.PI) / 180,
      yawDeg: wp.yawDeg,
      label: wp.label,
      groundHeight: Math.round(maxGround * 10) / 10,
    };
  });
}

/**
 * Surface height taking sea level into account (used for altitude AGL / collision checks).
 */
export function getSurfaceHeight(x, z) {
  return Math.max(WORLD.SEA_LEVEL, getTerrainHeight(x, z));
}
