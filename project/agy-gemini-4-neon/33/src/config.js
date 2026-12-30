/**
 * SkyVoyager — Shared Configuration, Physical Constants & Data Contracts
 * Coordinate system: Three.js right-handed Y-up (1 unit = 1 meter).
 *   -Z = North (Heading 0°), +X = East (90°), +Z = South (180°), -X = West (270°)
 *   Aircraft local frame: Nose = -Z, Right Wing = +X, Up = +Y
 */

export const WORLD = {
  SEA_LEVEL: 0,
  TERRAIN_EXTENT: 3600,       // Terrain mesh covers [-1800, +1800] on X and Z
  TERRAIN_SEGMENTS: 220,      // Crisp low-poly triangle grid (~16.4m vertex spacing)
  OCEAN_SIZE: 14000,
  FOG_COLOR: 0x9ad3f5,
  FOG_DENSITY: 0.00028,
  SKY_TOP_COLOR: 0x2679d6,
  SKY_HORIZON_COLOR: 0xbfe6ff,
  MAX_ALTITUDE: 900,
  WORLD_BOUNDARY: 2400,
};

export const UNITS = {
  MPS_TO_KNOTS: 1.9438445,
  METERS_TO_FEET: 3.28084,
};

/**
 * Main Island beachfront runway aligned along North (-Z) / South (+Z).
 * Aircraft spawns near south end facing -Z (Heading 000° / Runway 36).
 */
export const RUNWAY = {
  centerX: 0,
  centerZ: -20,
  width: 36,
  length: 400,                // Spans z in [-220, +180]
  elevation: 5.0,             // Exact flat deck height above SEA_LEVEL
  shoulderWidth: 58,          // Flat apron margin around runway
  blendMargin: 105,           // Smooth ramp blending into natural island terrain
  spawnX: 0,
  spawnZ: 152,                // Right beside zebra threshold stripes with 372m runway ahead!
  spawnHeadingDeg: 0,         // Facing -Z (North)
  airSpawnX: 0,
  airSpawnY: 95,
  airSpawnZ: 420,
  airSpawnSpeed: 58,          // m/s (~113 knots)
};

export const AIRCRAFT_CONFIG = {
  gearHeight: 1.55,           // Distance from aircraft origin (fuselage center) to bottom of main wheels
  collisionRadius: 2.2,       // Nose/wingtip clearance buffer
  wingSpan: 11.4,             // Total wingspan (tip at x = ±5.7)
  wingTipOffset: { x: 5.65, y: 0.55, z: 0.35 },
  // Aerodynamic parameters (tuned for responsive, exhilarating yet believable flight)
  mass: 950,                  // kg
  gravity: 9.81,              // m/s²
  maxThrust: 13500,           // N (gives lively climb & ~155 kt top speed)
  idleThrust: 900,            // N
  baseDragCoeff: 0.018,       // Parasitic drag coefficient (scaled to area*rho/2)
  inducedDragFactor: 0.085,   // Extra drag during high AoA / hard pull-ups
  groundFriction: 0.022,      // Rolling resistance on runway
  offRunwayFriction: 0.14,    // Grass/sand rolling resistance
  liftSlope: 0.0112,          // Lift factor per v²
  minFlySpeed: 28,            // m/s (~54 kts) liftoff / stall onset reference
  stallSpeed: 24,             // m/s (~47 kts) stall warning & nose-drop onset
  maxSpeed: 98,               // m/s (~190 kts) terminal/Vne soft cap
  pitchRate: 1.45,            // rad/s at optimal control authority
  rollRate: 2.25,             // rad/s
  yawRate: 0.95,              // rad/s
  coordinatedTurnFactor: 0.62,// Natural heading turn from bank angle
  throttleRate: 0.55,         // units/s (0..1)
  initialThrottle: 0.18,      // Gentle idling engine on runway
  safeTouchdownVy: -7.5,      // Max safe sink rate (m/s) on runway
  safeTouchdownRollDeg: 24,   // Max bank angle for safe touchdown
  safeTouchdownPitchDeg: 28,  // Max pitch angle for safe touchdown
};

export const RING_CONFIG = {
  radius: 17,                 // Generous, gratifying ring radius (34m diameter)
  tubeRadius: 1.35,
  triggerRadius: 20.5,        // Forgiving pass-through capture radius
  triggerHalfDepth: 11.0,     // Plane-crossing thickness tolerance
  pointsPerRing: 100,
  minGroundClearance: 24,     // Minimum meters above terrain/sea
};

/**
 * Island archetype descriptors shared between procedural terrain heightfield
 * and the HUD mini-radar.
 */
export const ISLANDS = [
  {
    id: 'emerald-haven',
    name: 'Emerald Haven',
    x: -230,
    z: -10,
    radiusX: 430,
    radiusZ: 360,
    peakHeight: 82,
    ridgeOffset: { x: -160, z: -20 },
    hasSnow: false,
  },
  {
    id: 'frostspire-west',
    name: 'Frostspire West',
    x: -175,
    z: -1080,
    radiusX: 290,
    radiusZ: 310,
    peakHeight: 215,
    hasSnow: true,
  },
  {
    id: 'frostspire-east',
    name: 'Frostspire East',
    x: 275,
    z: -1100,
    radiusX: 280,
    radiusZ: 300,
    peakHeight: 192,
    hasSnow: true,
  },
  {
    id: 'suncrest-atoll',
    name: 'Suncrest Atoll',
    x: 920,
    z: -680,
    radiusX: 330,
    radiusZ: 280,
    peakHeight: 122,
    hasSnow: false,
  },
  {
    id: 'cloudpeak',
    name: 'Cloudpeak Isle',
    x: 1020,
    z: 490,
    radiusX: 380,
    radiusZ: 350,
    peakHeight: 238,
    hasSnow: true,
  },
  {
    id: 'southern-reef',
    name: 'Southern Reef',
    x: 165,
    z: 1060,
    radiusX: 240,
    radiusZ: 210,
    peakHeight: 88,
    hasSnow: false,
  },
  {
    id: 'whispering-south',
    name: 'Whispering Isle S',
    x: -940,
    z: 580,
    radiusX: 300,
    radiusZ: 270,
    peakHeight: 142,
    hasSnow: false,
  },
  {
    id: 'whispering-north',
    name: 'Whispering Isle N',
    x: -1080,
    z: -470,
    radiusX: 310,
    radiusZ: 290,
    peakHeight: 168,
    hasSnow: true,
  },
];

/**
 * Planned golden ring waypoints (x, z, targetAltitude, yawDeg).
 * Exact final y is validated against getTerrainHeight(x, z) + minGroundClearance in terrain.js.
 */
export const RING_WAYPOINTS = [
  { x: 0,     z: -430,  alt: 42,  yawDeg: 0,    label: 'Runway Departure' },
  { x: 35,    z: -770,  alt: 68,  yawDeg: 8,    label: 'Canyon Gate' },
  { x: 52,    z: -1090, alt: 78,  yawDeg: 14,   label: 'Twin Peaks Pass' },
  { x: 420,   z: -1200, alt: 95,  yawDeg: 95,   label: 'Northern Strait' },
  { x: 840,   z: -880,  alt: 118, yawDeg: 138,  label: 'Suncrest Ridge' },
  { x: 1040,  z: -420,  alt: 58,  yawDeg: 168,  label: 'Lagoon Skim' },
  { x: 1190,  z: 80,    alt: 75,  yawDeg: 175,  label: 'East Sea Sprint' },
  { x: 880,   z: 540,   alt: 158, yawDeg: 215,  label: 'Cloudpeak Shoulder' },
  { x: 540,   z: 960,   alt: 62,  yawDeg: 235,  label: 'Coral Bay' },
  { x: 110,   z: 1030,  alt: 98,  yawDeg: 272,  label: 'Southern Reef' },
  { x: -460,  z: 860,   alt: 56,  yawDeg: 295,  label: 'Azure Channel' },
  { x: -910,  z: 320,   alt: 108, yawDeg: 345,  label: 'Whispering Pass' },
  { x: -990,  z: -320,  alt: 128, yawDeg: 25,   label: 'Frost Cliff Turn' },
  { x: -410,  z: -280,  alt: 66,  yawDeg: 105,  label: 'Emerald Return' },
];
