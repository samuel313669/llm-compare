import * as THREE from 'three';
import { clockToVec2, clamp, smoothstep, lerp } from '../utils/math.js';

export const WORLD = {
  WALL_RADIUS: 101,
  ROCK_TOP_RADIUS: 107,
  ROCK_DEPTH: 108,
  CRYSTAL_TIP_Y: -125,
  CLOUD_SEA_Y: -136,
  WALL_HEIGHT: 12,
  INNER_TERRACE_R: 57,
  INNER_TERRACE_Y: 17.0,
  UPPER_TERRACE_R: 38.5,
  UPPER_TERRACE_Z_OFFSET: -4.0,
  UPPER_TERRACE_Y: 30.0,
  CATHEDRAL_CENTER: new THREE.Vector3(0, 30.0, -10.0),
  ORB_CENTER: new THREE.Vector3(0, 105.5, -10.0),
  RESERVOIR_CENTER: new THREE.Vector3(0, 31.2, -39.5),
  SUN_DIR: new THREE.Vector3(-0.67, 0.39, 0.63).normalize(),
};

function makeSatellite(id, name, clock, dist, yTop, rTop, rockDepth, bridgeType) {
  const c = clockToVec2(clock, dist);
  return {
    id,
    name,
    clock,
    dist,
    yTop,
    rTop,
    rockDepth,
    bridgeType,
    theta: c.theta,
    ux: c.ux,
    uz: c.uz,
    center: new THREE.Vector3(c.x, yTop, c.z),
  };
}

// Ordered clockwise around the Main Island (matching Section 2.3 & 9.2):
// 8h (飞艇港岛) -> 10h (修道院岛) -> 12h (水车岛) -> 2h (钟塔岛) -> 4h (废墟岛) -> 5.2h (灯塔岛) -> 8h
export const SATELLITE_ISLANDS = [
  makeSatellite('airship', '飞艇港岛', 8.0, 244, 8.0, 34, 52, 'viaduct'),
  makeSatellite('monastery', '修道院岛', 10.0, 238, -6.0, 35, 54, 'single_arch'),
  makeSatellite('waterwheel', '水车岛', 12.0, 240, 42.0, 30, 58, 'aqueduct'),
  makeSatellite('belltower', '钟塔岛', 2.0, 242, 6.0, 28, 52, 'suspension'),
  makeSatellite('ruins', '废墟岛', 4.0, 238, -14.0, 32, 52, 'broken_stone'),
  makeSatellite('lighthouse', '灯塔岛', 5.2, 306, -26.0, 26, 48, 'none'),
];

export const SATELLITE_MAP = Object.fromEntries(
  SATELLITE_ISLANDS.map((isl) => [isl.id, isl])
);

// 4 scattered small rocky islets (Section 2.3: 三四块碎石小岛散在卫星岛之间和更远处，每块只有一棵树或一座小亭)
export const SMALL_ISLETS = [
  { id: 'islet_1', clock: 6.75, dist: 295, yTop: -22, rTop: 10.5, depth: 22, feature: 'gazebo' },
  { id: 'islet_2', clock: 9.05, dist: 288, yTop: 2, rTop: 9.5, depth: 20, feature: 'tree' },
  { id: 'islet_3', clock: 11.05, dist: 292, yTop: 18, rTop: 10.0, depth: 23, feature: 'tree' },
  { id: 'islet_4', clock: 3.05, dist: 286, yTop: -4, rTop: 11.0, depth: 24, feature: 'gazebo' },
].map((d) => {
  const c = clockToVec2(d.clock, d.dist);
  return { ...d, center: new THREE.Vector3(c.x, d.yTop, c.z) };
});

// 3 distant floating island silhouettes veiled in atmospheric haze (Section 11)
export const DISTANT_SILHOUETTES = [
  { clock: 10.8, dist: 980, yTop: 55, rTop: 95, depth: 175, hasSpire: true },
  { clock: 1.35, dist: 1160, yTop: 30, rTop: 115, depth: 205, hasSpire: true },
  { clock: 7.15, dist: 1080, yTop: -15, rTop: 82, depth: 145, hasSpire: false },
].map((d) => {
  const c = clockToVec2(d.clock, d.dist);
  return { ...d, center: new THREE.Vector3(c.x, d.yTop, c.z) };
});

/**
 * Exact ground elevation on the Main Island at world (x, z).
 * Ensures every house, stair, market stall, street arch, and tree sits flush on the terraced terrain.
 */
export function getMainIslandGroundY(x, z) {
  const dzUpper = z - WORLD.UPPER_TERRACE_Z_OFFSET;
  const rUpper = Math.hypot(x, dzUpper * 0.92);
  if (rUpper <= WORLD.UPPER_TERRACE_R) {
    return WORLD.UPPER_TERRACE_Y;
  }

  // Grand staircase ramp corridor along front +Z axis (x in [-10.5, 10.5], z from +33 to +68)
  if (Math.abs(x) <= 10.5 && z >= 32.5 && z <= 68.5) {
    const t = clamp((z - 33.0) / (67.5 - 33.0), 0, 1);
    return lerp(WORLD.UPPER_TERRACE_Y, 11.2, t);
  }

  const r = Math.hypot(x, z);
  if (r <= WORLD.INNER_TERRACE_R) {
    return WORLD.INNER_TERRACE_Y;
  }

  if (r <= 97.5) {
    const t = clamp((r - WORLD.INNER_TERRACE_R) / (97.5 - WORLD.INNER_TERRACE_R), 0, 1);
    // Smooth stepped city hillside from 13.6m down to 1.8m
    return lerp(13.6, 1.8, smoothstep(0, 1, t));
  }

  if (r <= WORLD.ROCK_TOP_RADIUS) {
    const t = clamp((r - 97.5) / (WORLD.ROCK_TOP_RADIUS - 97.5), 0, 1);
    return lerp(1.8, 0.0, t);
  }

  return 0.0;
}

// Rim waterfall drop locations (connecting Section 7 water system to Section 3 waterfalls)
export const RIM_WATERFALLS = [
  { id: 'wf_front_right', x: 63, z: 81, width: 6.8, hasRainbow: true }, // East stepped cascade outlet
  { id: 'wf_front_left', x: -73, z: 71, width: 5.4, hasRainbow: false }, // Lower city canal south-west outlet
  { id: 'wf_back_right', x: 56, z: -86, width: 4.8, hasRainbow: false }, // Secondary canal overflow outlet
];
