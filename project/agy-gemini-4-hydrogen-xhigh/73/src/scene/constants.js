// Spatial layout constants, anime sunshower color palette, and deterministic helpers.

export const LAYOUT = {
  BASE_HALF: 16.0,
  BASE_BOTTOM_Y: -4.2,
  PLINTH_TOP_Y: -3.85,
  SEABED_DEEP_Y: -3.35,
  WATER_Y: -0.35,
  PLATFORM_Y: 0.45,
  BREAKWATER_Y: 1.15,
  QUAY_Y: 1.4,
  CURB_HEIGHT: 0.16,
  QUAY_X_EDGE: -2.2,
  UPPER_QUAY_Z_EDGE: -4.5,
  UPPER_QUAY_X_END: 8.2,
  BREAKWATER_X_START: 7.8,
  BREAKWATER_X_END: 13.4,
  BREAKWATER_Z: -5.5,
  BREAKWATER_HALF_W: 1.05,
  LIGHTHOUSE_POS: [12.75, 1.15, -5.5],
  TOUR_DURATION: 60.0,
};

export const PALETTE = {
  SKY_TOP: 0xd8eff5,
  SKY_HORIZON: 0xf4fbfc,
  SUN_WARM: 0xfff0c7,
  SHADOW_CYAN: 0x3a6f83,
  CONCRETE_LIGHT: 0xdce4e6,
  CONCRETE_MID: 0xc2cfd4,
  CONCRETE_WET: 0x9eb2ba,
  SEAWALL_TIDAL: 0x456972,
  HAZARD_YELLOW: 0xf2c94c,
  HAZARD_BLACK: 0x263238,
  WATER_SHALLOW: 0x6dd1cb,
  WATER_DEEP: 0x2b7e88,
  WATER_SURFACE: 0x52b9ba,
  FOAM_WHITE: 0xf4fbfd,
  BOAT_WHITE: 0xf3f7f8,
  BOAT_RUST: 0xb96846,
  HULL_BLUE: 0x386985,
  LIFEBUOY_ORANGE: 0xec6d3a,
  ROPE_ORANGE_RED: 0xc95f3c,
  CAST_IRON: 0x2c363b,
  RUST_METAL: 0x8e563e,
  WAREHOUSE_WALL: 0xd9e1e2,
  WAREHOUSE_ROOF: 0x5c7c89,
  WAITING_WALL: 0xefe9da,
  WAITING_TRIM: 0x5c8f99,
  HILL_GRASS: 0x7cb678,
  TREE_GREEN_A: 0x579c6d,
  TREE_GREEN_B: 0x74b375,
  RAIN_GOLD: 0xffe4a0,
  OUTLINE_INK: 0x2b4b5c,
};

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fract(x) {
  return x - Math.floor(x);
}

export function hash2(x, z) {
  return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453123);
}

export function getSeabedHeight(x, z) {
  // Smooth coastal basin sloping from concrete walls/slipway down to deep basin
  const dxQuay = Math.max(0, x - LAYOUT.QUAY_X_EDGE);
  const dzUpper = Math.max(0, z - LAYOUT.UPPER_QUAY_Z_EDGE);
  const isOuterSea = z < LAYOUT.BREAKWATER_Z - 0.5 && x > LAYOUT.UPPER_QUAY_X_END - 0.4;

  let baseDepth = -3.38;
  if (isOuterSea) {
    baseDepth = -3.45;
  } else {
    const shoreDist = Math.min(dxQuay, dzUpper);
    baseDepth = lerp(-2.45, -3.42, smoothstep(0.0, 5.5, shoreDist));
  }

  // Shallow ramp shelf in front of the slipway
  const slipDx = clamp((x - (-2.2)) / 3.8, 0, 1);
  const slipDz = Math.abs(z - 11.5);
  if (x > -3.0 && slipDz < 3.5) {
    const shelf = (1.0 - smoothstep(1.2, 3.5, slipDz)) * (1.0 - slipDx);
    baseDepth = lerp(baseDepth, -1.35, shelf * 0.85);
  }

  // Subtle sand ripples and mounds near breakwater tetrapods
  const bwDist = Math.hypot(
    clamp(x, LAYOUT.BREAKWATER_X_START, LAYOUT.BREAKWATER_X_END) - x,
    z - LAYOUT.BREAKWATER_Z
  );
  if (bwDist < 3.6) {
    baseDepth = lerp(baseDepth, -2.05, (1.0 - smoothstep(0.5, 3.6, bwDist)) * 0.65);
  }

  const undulation =
    Math.sin(x * 0.42 + z * 0.31) * 0.12 +
    Math.cos(x * 0.85 - z * 0.62) * 0.06;

  return clamp(baseDepth + undulation, -3.65, -1.05);
}

export function getSlipwaySurfaceY(x) {
  // Slipway descends from QUAY_Y (1.40) at x = -7.0 down to -0.90 at x = -2.2
  const t = clamp((x - (-7.0)) / (4.8), 0, 1);
  return lerp(LAYOUT.QUAY_Y, -0.9, t);
}

/**
 * Deterministic environmental state at time t (seconds).
 * Works identically for continuous free view (looping gently) and videoExport (0..60s).
 */
export function getEnvironmentState(t) {
  const cyc = ((t % 60.0) + 60.0) % 60.0;

  // Gust 1 peaks around t=28.5s (for tour Shot 6!), Gust 2 subtle around t=51s
  const gust1 = Math.exp(-Math.pow((cyc - 28.5) / 2.6, 2));
  const gust2 = 0.55 * Math.exp(-Math.pow((cyc - 50.5) / 2.2, 2));
  const gustWave = clamp(gust1 + gust2, 0, 1);
  // Gust wave sweeps from sea (+X=+15) toward shore (-X=-15)
  const gustProgress = gust1 > gust2 ? (cyc - 24.5) / 8.0 : (cyc - 47.0) / 7.5;
  const gustFrontX = lerp(16.5, -16.5, clamp(gustProgress, 0, 1));

  // Cloud shadow slowly drifts across sun around t=32.5..38s
  const cloudPulse = Math.exp(-Math.pow((cyc - 35.0) / 2.4, 2));
  const cloudFrontX = lerp(18.0, -18.0, smoothstep(30.5, 39.5, cyc));
  const cloudFrontZ = lerp(-14.0, 14.0, smoothstep(30.5, 39.5, cyc));

  // Rain intensity: gentle sunshower ebb and flow
  // Eases noticeably during t=16..24s (cat strolls out) and t=39..48s (rainbow blooms!)
  const ease1 = Math.exp(-Math.pow((cyc - 20.5) / 3.5, 2));
  const ease2 = Math.exp(-Math.pow((cyc - 43.0) / 3.8, 2));
  const swell = Math.exp(-Math.pow((cyc - 10.0) / 3.8, 2)) + 0.7 * Math.exp(-Math.pow((cyc - 54.0) / 3.5, 2));
  const rainIntensity = clamp(0.62 - 0.34 * ease1 - 0.38 * ease2 + 0.28 * swell, 0.22, 1.0);

  // Rainbow blooms softly when rain eases around t=39..49s
  const rainbowOpacity = smoothstep(38.0, 41.5, cyc) * (1.0 - smoothstep(46.0, 50.5, cyc)) * 0.42;

  // Lighthouse daytime brief flash when cloud dims around t=33.5..37.5s
  const beaconPulse = smoothstep(33.2, 34.4, cyc) * (1.0 - smoothstep(36.2, 37.8, cyc));

  // Sun brightness gently drops during cloud passage
  const sunStrength = lerp(1.0, 0.62, cloudPulse);

  return {
    time: t,
    cycleTime: cyc,
    windBase: 0.24 + 0.08 * Math.sin(t * 0.45),
    gustStrength: gustWave,
    gustFrontX,
    cloudDim: cloudPulse,
    cloudFrontX,
    cloudFrontZ,
    sunStrength,
    rainIntensity,
    rainbowOpacity,
    beaconPulse,
  };
}
