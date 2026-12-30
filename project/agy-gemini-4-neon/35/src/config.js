/**
 * PolyDrive City — Core Configuration, Shared Geometry Layout & Deterministic PRNG
 *
 * Coordinate Convention (Right-Handed Y-Up):
 *   heading = 0  => facing North (-Z): fwd = (-sin(h), 0, -cos(h)), right = (cos(h), 0, -sin(h))
 *   turning Left (A)  => heading increases (+yaw, CCW from above)
 *   turning Right (D) => heading decreases (-yaw, CW from above)
 *   car local space: -Z = front, +Z = rear, +X = right, -X = left, +Y = up
 *   chassis pitch: +rotation.x = nose UP (accelerate), -rotation.x = nose DOWN (brake)
 *   chassis roll:  -rotation.z = lean RIGHT (turn left), +rotation.z = lean LEFT (turn right)
 */

export const CITY_CONFIG = {
  GRID_SIZE: 7,           // 7x7 = 49 blocks (>= 6x6 required)
  BLOCK_SIZE: 36,         // Outer block footprint (includes sidewalk)
  SIDEWALK_WIDTH: 3.2,    // Raised sidewalk border on each side of a block
  SIDEWALK_HEIGHT: 0.22,  // Curb height
  ROAD_WIDTH: 14,         // Two-way asphalt road width
  CELL_PITCH: 50,         // BLOCK_SIZE + ROAD_WIDTH
  HALF_CITY: 182,         // (7 * 50 + 14) / 2
  WORLD_BOUND: 181.5,     // Perimeter collision boundary for car
  PARK_ROW: 3,            // Exact center block (3, 3) => world (0, 0)
  PARK_COL: 3,
  SEED: 20260707,
};

export const CAR_CONFIG = {
  LENGTH: 4.4,
  WIDTH: 2.02,
  HEIGHT: 1.24,
  HALF_LENGTH: 2.2,
  HALF_WIDTH: 1.01,
  WHEEL_RADIUS: 0.36,
  WHEEL_WIDTH: 0.28,
  WHEEL_BASE: 2.66,       // Distance front-to-rear axles
  FRONT_AXLE_Z: -1.32,    // Local Z of front wheels (-Z is front)
  REAR_AXLE_Z: 1.34,      // Local Z of rear wheels (+Z is rear)
  TRACK_HALF_WIDTH: 0.94, // Half width between left & right wheel centers
  MAX_FORWARD_SPEED: 42,  // m/s (~151 km/h)
  MAX_REVERSE_SPEED: 14,  // m/s (~50 km/h)
  ACCEL_RATE: 25,         // m/s^2
  BRAKE_DECEL: 38,        // m/s^2
  REVERSE_ACCEL: 16,      // m/s^2
  COAST_DRAG: 0.85,       // 1/s exponential coast resistance
  AIR_DRAG: 0.008,        // Quadratic aerodynamic drag
  MAX_STEER_ANGLE: 0.56,  // rad (~32 deg)
  STEER_RATE: 6.5,        // rad/s steering wheel responsiveness
  NORMAL_LATERAL_GRIP: 9.8,
  DRIFT_LATERAL_GRIP: 1.95,
  DRIFT_YAW_BOOST: 1.36,
  DRIFT_SPEED_DRAG: 0.35, // Slight speed scrub during drift
  DRIFT_MIN_SPEED: 6.5,   // m/s needed to register an active drift
  DRIFT_SLIP_THRESHOLD: 0.16, // rad slip angle for drift effects
  COLLISION_RESTITUTION: 0.42,
  COLLISION_SPEED_KEEP: 0.48,
};

export const SPAWN_CONFIG = {
  x: 25,       // Center of Road 4 (East of Central Park)
  z: 48,       // Just south of Central Park's SE intersection
  heading: 0,  // Facing North (-Z), Central Park on left, boulevard & skyline ahead
};

export const CAMERA_MODES = [
  {
    id: 'close',
    label: '近景追尾',
    distance: 7.4,
    height: 3.1,
    lookAhead: 7.5,
    lookHeight: 1.15,
    posStiffness: 9.5,
    lookStiffness: 12.0,
    baseFov: 58,
    maxFovBoost: 11,
  },
  {
    id: 'far',
    label: '远景追尾',
    distance: 13.8,
    height: 6.4,
    lookAhead: 9.0,
    lookHeight: 1.3,
    posStiffness: 7.0,
    lookStiffness: 10.0,
    baseFov: 55,
    maxFovBoost: 8,
  },
  {
    id: 'top',
    label: '俯视视角',
    distance: 7.0,
    height: 36.0,
    lookAhead: 6.5,
    lookHeight: 0.0,
    posStiffness: 6.5,
    lookStiffness: 9.0,
    baseFov: 50,
    maxFovBoost: 4,
  },
];

export const PALETTE = {
  day: {
    skyTop: 0x3b8beb,
    skyHorizon: 0xbde4ff,
    skyBottom: 0xdff2ff,
    fogColor: 0xcbe8ff,
    sunColor: 0xfff4d6,
    sunIntensity: 2.15,
    hemiSky: 0x9bd6ff,
    hemiGround: 0x6f7a68,
    hemiIntensity: 0.92,
    ambientColor: 0xffffff,
    ambientIntensity: 0.28,
  },
  night: {
    skyTop: 0x05091a,
    skyHorizon: 0x101c42,
    skyBottom: 0x091026,
    fogColor: 0x0b1330,
    sunColor: 0x6f94ff,
    sunIntensity: 0.42,
    hemiSky: 0x223878,
    hemiGround: 0x121526,
    hemiIntensity: 0.45,
    ambientColor: 0x1d2951,
    ambientIntensity: 0.22,
  },
  buildings: [
    0xf5efe6, // Warm ivory
    0xe6ecf5, // Cool pearl
    0xdce8e0, // Mint concrete
    0xf7e1d3, // Soft apricot
    0xd9e3f0, // Slate ice
    0xede3f5, // Pale lavender
    0xf3e8c8, // Sandstone cream
    0xcfdbe6, // Steel blue-gray
    0xead6d1, // Terracotta blush
    0xd6e6e8, // Seafoam mist
  ],
  accents: [
    0xff5a5f, // Coral red
    0x00d2ff, // Cyber cyan
    0xffb703, // Amber gold
    0x2ec4b6, // Turquoise
    0xff4ecd, // Neon magenta
    0x7c5cff, // Electric violet
    0x38d9a9, // Emerald mint
    0xff7b39, // Sunset orange
  ],
  windowColors: [
    '#ffe599', // Warm apartment gold
    '#ffd166', // Rich amber
    '#fff3cf', // Soft tungsten
    '#a8e6ff', // Office cool cyan
    '#72efdd', // Cyber teal
    '#ff99d6', // Neon pink studio
  ],
};

/**
 * Deterministic PRNG (Mulberry32)
 */
export function createRng(seed = CITY_CONFIG.SEED) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Block center world coordinates for grid cell (row, col) in [0..GRID_SIZE-1]
 */
export function getBlockCenter(row, col) {
  const half = (CITY_CONFIG.GRID_SIZE - 1) / 2;
  return {
    x: (col - half) * CITY_CONFIG.CELL_PITCH,
    z: (row - half) * CITY_CONFIG.CELL_PITCH,
  };
}

/**
 * Road centerline coordinate for road index in [0..GRID_SIZE] (8 roads for 7x7 grid)
 */
export function getRoadCoord(index) {
  return -CITY_CONFIG.HALF_CITY + CITY_CONFIG.ROAD_WIDTH * 0.5 + index * CITY_CONFIG.CELL_PITCH;
}

/**
 * Forward and right unit vectors on XZ plane for a given heading (rad)
 */
export function getHeadingVectors(heading) {
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  return {
    fwdX: -sinH,
    fwdZ: -cosH,
    rightX: cosH,
    rightZ: -sinH,
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}
