// Shared scene constants, bridge geometry math, lighting presets, and camera flyover path.
// Coordinate system (1 unit = 2 meters):
//   Y = 0: San Francisco Bay water surface
//   Z axis: Bridge longitudinal axis (-Z = North / Marin Headlands, +Z = South / Presidio SF)
//   X axis: Transverse axis (-X = West / Pacific Ocean & Sunset, +X = East / San Francisco Bay)

export const BRIDGE_CONFIG = Object.freeze({
  // Real-world Golden Gate Bridge scaled cleanly at 1 unit = 2 meters
  WATER_Y: 0,
  MAIN_SPAN: 640,          // 1280 m between North (-320) and South (+320) towers
  HALF_MAIN_SPAN: 320,     // Tower Z = ±320
  SIDE_SPAN: 172,          // 344 m from tower (±320) to concrete pylon (±492)
  PYLON_Z: 492,            // Art Deco concrete pylon Z = ±492
  ANCHORAGE_Z: 536,        // Cable anchorage block Z = ±536
  APPROACH_END_Z: 680,     // Approach viaducts enter headlands at Z = ±680

  DECK_Y: 33.5,            // 67 m roadway clearance above water
  DECK_WIDTH: 14.4,        // 28.8 m overall deck width (roadway + sidewalks)
  ROAD_WIDTH: 11.2,        // 6 traffic lanes + central divider
  TRUSS_DEPTH: 4.2,        // Underside stiffening steel truss depth (y = 29.3..33.5)

  CABLE_X: 7.4,            // Left (-7.4) and Right (+7.4) main cable / tower leg centers
  TOWER_TOP_Y: 114.0,      // 228 m tower summit / cable saddle center
  PIER_TOP_Y: 6.5,         // Concrete pier cap above water
  PIER_BOTTOM_Y: -10.0,    // Extends securely below water surface

  CABLE_MID_Y: 35.8,       // Lowest point of main cable at mid-span (z = 0), clear above deck
  PYLON_CABLE_Y: 39.2,     // Cable saddle elevation at Art Deco end pylons (z = ±492)
  ANCHORAGE_Y: 26.5,       // Cable entry elevation into concrete anchorage housing (z = ±536)
  MAIN_CABLE_RADIUS: 0.52, // Visually crisp proportional diameter (~2.0m visual read at aerial distance)
  SIDE_SPAN_SAG: 5.655,    // Equal-horizontal-tension parabolic sag: 78.2 * (172 / 640)^2

  SUSPENDER_SPACING: 8.0,  // 16 m real-world suspender spacing (authentic 50 ft intervals!)
  SUSPENDER_RADIUS: 0.065,

  // Authentic International Orange paint & complementary palette
  COLORS: Object.freeze({
    INTERNATIONAL_ORANGE: 0xC0362C,
    INTERNATIONAL_ORANGE_HEX: '#C0362C',
    ASPHALT: 0x26292e,
    SIDEWALK: 0x706c66,
    CONCRETE: 0xa69d91,
    CONCRETE_DARK: 0x6f685f,
    STEEL_DARK: 0x3b2421,
  }),

  // 6 Traffic Lanes: 3 Northbound (-Z, east side +X), 3 Southbound (+Z, west side -X)
  LANES: Object.freeze([
    { x: 1.35, dir: -1, speedFactor: 1.18 },
    { x: 3.05, dir: -1, speedFactor: 1.00 },
    { x: 4.75, dir: -1, speedFactor: 0.84 },
    { x: -1.35, dir: 1, speedFactor: 1.18 },
    { x: -3.05, dir: 1, speedFactor: 1.00 },
    { x: -4.75, dir: 1, speedFactor: 0.84 },
  ]),
});

/**
 * Exact continuous mathematical profile for the Golden Gate Bridge main suspension cables.
 * Uses a weighted parabola-catenary curve across the main span (|z| <= 320),
 * equal-horizontal-tension parabolic sag across both side spans (320 < |z| <= 492),
 * and straight tensioned backstay into the concrete anchorages (492 < |z| <= 536).
 *
 * @param {number} z Longitudinal coordinate along the bridge
 * @returns {number} Cable centerline Y elevation
 */
export function getCableY(z) {
  const az = Math.abs(z);
  const {
    HALF_MAIN_SPAN,
    PYLON_Z,
    ANCHORAGE_Z,
    TOWER_TOP_Y,
    CABLE_MID_Y,
    PYLON_CABLE_Y,
    ANCHORAGE_Y,
    SIDE_SPAN_SAG,
  } = BRIDGE_CONFIG;

  if (az <= HALF_MAIN_SPAN) {
    // Smooth catenary-blended parabola (authentic suspension bridge dead-load + cable self-weight curve)
    const u = az / HALF_MAIN_SPAN; // [0, 1]
    const parabola = u * u;
    const k = 1.15;
    const catenary = (Math.cosh(k * u) - 1) / (Math.cosh(k) - 1);
    const curve = 0.82 * parabola + 0.18 * catenary;
    return CABLE_MID_Y + (TOWER_TOP_Y - CABLE_MID_Y) * curve;
  }

  if (az <= PYLON_Z) {
    const t = (az - HALF_MAIN_SPAN) / (PYLON_Z - HALF_MAIN_SPAN); // [0, 1]
    const chord = TOWER_TOP_Y * (1 - t) + PYLON_CABLE_Y * t;
    const sag = SIDE_SPAN_SAG * 4 * t * (1 - t);
    return chord - sag;
  }

  if (az <= ANCHORAGE_Z) {
    const t = (az - PYLON_Z) / (ANCHORAGE_Z - PYLON_Z);
    return PYLON_CABLE_Y * (1 - t) + ANCHORAGE_Y * t;
  }

  return ANCHORAGE_Y;
}

/**
 * Returns true if z lies inside the exclusion zone around either main tower leg or pylon
 * where vertical suspenders should not be placed.
 */
export function isSuspenderClear(z) {
  const az = Math.abs(z);
  if (az > BRIDGE_CONFIG.PYLON_Z - 6) return false;
  if (Math.abs(az - BRIDGE_CONFIG.HALF_MAIN_SPAN) < 7.5) return false;
  return true;
}

// Three curated cinematic lighting moods
export const LIGHTING_PRESETS = Object.freeze({
  sunset: {
    id: 'sunset',
    label: '金色日落',
    skyZenith: 0x1a2748,
    skyMid: 0x6b3a54,
    skyHorizon: 0xf48942,
    skyGlow: 0xffc66d,
    sunDirection: [-0.88, 0.17, -0.44], // Low golden sun over the Pacific (-X, slight North)
    sunColor: 0xffa652,
    sunIntensity: 3.8,
    sunDiscColor: 0xffe4a8,
    hemiSky: 0xff9b66,
    hemiGround: 0x263147,
    hemiIntensity: 1.05,
    ambientColor: 0x4b2f3c,
    ambientIntensity: 0.45,
    fillColor: 0x6a86bd,
    fillIntensity: 0.65,
    fogColor: 0xc97b58,
    baseFogDensity: 0.00052,
    fogLayerColor: 0xf6b180,
    fogLayerOpacity: 0.46,
    waterDeep: 0x0c2138,
    waterShallow: 0x1c4559,
    waterSunColor: 0xffb35c,
    waterSunStrength: 2.3,
    starIntensity: 0.18,
    bridgeLightsIntensity: 0.65,
    trafficGlowScale: 0.85,
    cityGlow: 0.55,
    exposure: 1.08,
    bloomStrength: 0.42,
    bloomThreshold: 0.82,
    bloomRadius: 0.55,
  },
  morning: {
    id: 'morning',
    label: '晨雾白昼',
    skyZenith: 0x3b78b8,
    skyMid: 0x8cb8d9,
    skyHorizon: 0xdfe9ef,
    skyGlow: 0xfff8eb,
    sunDirection: [0.68, 0.56, 0.47], // Crisp bright morning sun from East-Southeast
    sunColor: 0xfff4e0,
    sunIntensity: 3.4,
    sunDiscColor: 0xfffdf5,
    hemiSky: 0xcfe4f7,
    hemiGround: 0x455b69,
    hemiIntensity: 1.35,
    ambientColor: 0x9bb5c7,
    ambientIntensity: 0.55,
    fillColor: 0xaad0ed,
    fillIntensity: 0.75,
    fogColor: 0xd4dfe6,
    baseFogDensity: 0.00068,
    fogLayerColor: 0xf4f8fa,
    fogLayerOpacity: 0.68,
    waterDeep: 0x0f3b57,
    waterShallow: 0x24677e,
    waterSunColor: 0xfff6e5,
    waterSunStrength: 1.5,
    starIntensity: 0.0,
    bridgeLightsIntensity: 0.08,
    trafficGlowScale: 0.25,
    cityGlow: 0.0,
    exposure: 1.04,
    bloomStrength: 0.20,
    bloomThreshold: 0.92,
    bloomRadius: 0.40,
  },
  night: {
    id: 'night',
    label: '璀璨夜景',
    skyZenith: 0x030712,
    skyMid: 0x09152c,
    skyHorizon: 0x162642,
    skyGlow: 0x2a3f66,
    sunDirection: [-0.62, 0.34, -0.71], // Silvery crescent/full moon over bay
    sunColor: 0x8bb6ff,
    sunIntensity: 1.15,
    sunDiscColor: 0xdceaff,
    hemiSky: 0x1e355e,
    hemiGround: 0x080e1c,
    hemiIntensity: 0.65,
    ambientColor: 0x121d33,
    ambientIntensity: 0.42,
    fillColor: 0x3b5891,
    fillIntensity: 0.45,
    fogColor: 0x0c182e,
    baseFogDensity: 0.00046,
    fogLayerColor: 0x273f66,
    fogLayerOpacity: 0.32,
    waterDeep: 0x030914,
    waterShallow: 0x0a1c30,
    waterSunColor: 0x9ec5ff,
    waterSunStrength: 0.62,
    starIntensity: 1.0,
    bridgeLightsIntensity: 1.65,
    trafficGlowScale: 1.65,
    cityGlow: 1.0,
    exposure: 1.10,
    bloomStrength: 0.68,
    bloomThreshold: 0.64,
    bloomRadius: 0.62,
  },
});

// Initial cinematic establishing shot (East-Southeast aerial vantage overlooking South Tower & sunset)
export const INITIAL_CAMERA = Object.freeze({
  position: [265, 96, 435],
  target: [-10, 48, 60],
  fov: 46,
});

// Choreographed closed-loop Cinematic Flyover spline:
// Low bay skim -> bank past South Tower -> soar along cables & glowing deck -> crown North Tower -> sweeping Marin Headlands reveal
export const FLYOVER_WAYPOINTS = Object.freeze({
  positions: [
    [255, 84, 450],    // Establishing aerial over SF Bay looking NW
    [135, 32, 345],    // Low dramatic bay skim approaching South Tower
    [42, 46, 215],     // Swooping close beside main deck & red/white traffic ribbons
    [34, 72, 20],      // Gliding mid-span alongside sweeping main cable & suspenders
    [52, 128, -225],   // Climbing majestically toward North Tower Art Deco crown
    [-46, 134, -365],  // Banking around North Tower summit with Pacific sunset behind
    [-195, 92, -175],  // Wide Pacific-side helicopter sweep showcasing full bridge silhouette
    [-165, 58, 220],   // Sweeping under sunset glare past South Tower west face
    [60, 118, 505],    // High cinematic crane reveal over Presidio anchorage back to start
  ],
  targets: [
    [-8, 52, 80],
    [-4, 58, 280],
    [-2, 38, 0],
    [-5, 56, -240],
    [0, 96, -320],
    [0, 52, 0],
    [0, 48, 40],
    [6, 56, 310],
    [-4, 52, 160],
  ],
});
