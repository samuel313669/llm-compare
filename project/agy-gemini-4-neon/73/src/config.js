import * as THREE from 'three';

// Spatial constants for the 24 x 24 square collectible miniature diorama
export const DIORAMA = {
  HALF: 12.0,
  SIZE: 24.0,
  WATER_Y: 0.0,
  QUAY_Y: 1.35,
  BOARDING_Y: 0.36,
  SEABED_Y: -2.75,
  PLINTH_BOTTOM_Y: -3.12,
  WEST_QUAY_X: -2.4,
  SOUTH_QUAY_Z: 5.4,
  SOUTH_QUAY_MAX_X: 6.4,
  BREAKWATER_Z_MIN: -7.4,
  BREAKWATER_Z_MAX: -5.6,
  BREAKWATER_MAX_X: 5.6,
  BREAKWATER_Y: 1.52,
  SLIPWAY_X_MIN: -5.2,
  SLIPWAY_X_MAX: -1.5,
  SLIPWAY_Z_MIN: -5.6,
  SLIPWAY_Z_MAX: -3.5,
  TOUR_DURATION: 60.0,
};

// Anime sunshower high-key palette
export const PALETTE = {
  skyZenith: 0xb9e6ef,
  skyMid: 0xe3f6f8,
  skyHorizon: 0xf9faf2,
  sunColor: 0xfff5d6,
  goldHighlight: 0xffe49c,
  tealShadow: 0x2a6178,
  inkOutline: 0x254b5d,
  inkSoft: 0x355e70,
  concreteLight: 0xdde5e7,
  concreteMid: 0xc2cfd3,
  concreteWet: 0x9db4bc,
  concreteDark: 0x6c8791,
  waterShallow: 0x6ed4d4,
  waterMid: 0x3ca3b0,
  waterDeep: 0x1d667c,
  waterFoam: 0xf4fbfc,
  hazardYellow: 0xf4cb43,
  hazardBlack: 0x2b363c,
  ropeOrange: 0xd9683b,
  ropeWet: 0x6f3320,
  lifebuoyOrange: 0xf06d3d,
  boatWhite: 0xf6fafb,
  boatCream: 0xeef3f2,
  boatHullRed: 0xc85848,
  boatHullTeal: 0x2c6e82,
  castIron: 0x2c373d,
  rustWarm: 0xa45a3d,
  rustDark: 0x6b3b2a,
  warehouseWall: 0xcfdde0,
  warehouseTrim: 0x5c8999,
  waitingWall: 0xeef4f2,
  waitingFrame: 0x56969e,
  woodWarm: 0xc89a68,
  woodDark: 0x7e5a3b,
  raincoatYellow: 0xf7cf3c,
  foliageLight: 0x76b87e,
  foliageMid: 0x4f9468,
  foliageDeep: 0x2e6b58,
  kawaraRoof: 0x4a6475,
  plasterWarm: 0xf3eee2,
};

// Afternoon seaside sun direction (WSW high sky, streaming through warehouse clerestory & boat glass)
export const SUN_DIR = new THREE.Vector3(-0.62, 0.72, 0.31).normalize();

// Shared reactive uniforms referenced by all custom anime, water, rain & caustic shaders
export const SHARED_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
  uShadowTint: { value: new THREE.Color(PALETTE.tealShadow) },
  uRimColor: { value: new THREE.Color(PALETTE.goldHighlight) },
  uSkyColor: { value: new THREE.Color(PALETTE.skyMid) },
  uCloudOffset: { value: new THREE.Vector2(0, 0) },
  uCloudDimGlobal: { value: 0 },
  uRainIntensity: { value: 0.58 },
  uGustFrontX: { value: 40.0 },
  uGustStrength: { value: 0.0 },
  uWindDir: { value: new THREE.Vector2(-0.92, 0.39) },
  uWakeCenter: { value: new THREE.Vector2(2.2, -4.65) },
  uWakeDir: { value: new THREE.Vector2(1.0, 0.0) },
  uWakeStrength: { value: 0.0 },
  uWakeTime: { value: 0.0 },
  uViewportSize: { value: new THREE.Vector2(1280, 720) },
};

// Deterministic PRNG (Mulberry32) so geometry & variation are 100% reproducible
export function createRng(seed = 73019) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic environmental timeline evaluation.
 * Keeps motion restrained and staggered so at most one noticeable event leads at a time:
 * - Sea gust sweeps west across the harbor around t = 26..32.5s (and repeats ~every 44s after)
 * - Thin cloud shadow sweeps across around t = 49.0..54.5s (triggering brief lighthouse flash at peak)
 * - Rain waxes gently and eases around t = 52..59s (faint rainbow appears!) and earlier light pause t = 22..26s
 */
export function evalGustEvent(t) {
  // Primary tour gust centered at t = 28.4s; repeats smoothly every 46s in extended interactive mode
  let localT = t;
  if (t > 36) {
    localT = 24.5 + ((t - 36) % 46);
  }
  const gustStart = 25.6;
  const gustEnd = 32.8;
  if (localT < gustStart || localT > gustEnd) {
    return { active: false, strength: 0, frontX: 40.0 };
  }
  const u = (localT - gustStart) / (gustEnd - gustStart);
  const env = Math.sin(u * Math.PI);
  // Front sweeps from East sea (X = +15) across harbor to hillside (X = -15)
  const frontX = lerp(15.5, -15.5, u);
  return {
    active: true,
    strength: Math.pow(env, 0.85),
    frontX,
  };
}

/**
 * Local wind strength at world position (x, z) at time t:
 * Base gentle sea breeze + propagating gust pulse as the gust front passes x.
 */
export function evalLocalWind(x, z, t) {
  const base = 0.22 + 0.08 * Math.sin(t * 0.75 + x * 0.14 - z * 0.09);
  const gust = evalGustEvent(t);
  if (!gust.active) return base;
  // Slightly angled wind front coming from ENE/ESE
  const projPos = x * 0.92 - z * 0.26;
  const dist = projPos - gust.frontX;
  // Sharp leading edge, gentler trailing tail
  const wave = Math.exp(-(dist * dist) / (dist < 0 ? 18.0 : 32.0));
  return base + gust.strength * wave * 1.15;
}

/**
 * Drifting thin cloud shadow across the diorama [0..1] where 1 = shaded by passing cloud.
 * Matches the GLSL cloud shadow function used in animeMaterial.js & waterAndPuddles.js.
 */
export function evalCloudShadowAt(x, z, t) {
  // Subtle ambient thin cloud drift + scheduled darker cloud pass around t = 49.0..54.5s (and every 64s)
  const cx = x * 0.085 - t * 0.26;
  const cz = z * 0.075 + t * 0.14;
  const softDrift = 0.5 + 0.5 * Math.sin(cx + Math.sin(cz * 1.3) * 0.7);
  const ambientCloud = smoothstep(0.68, 0.96, softDrift) * 0.22;

  // Scheduled prominent cloud veil passing diagonally across the harbor
  let cycleT = t % 64.0;
  const passStart = 48.2;
  const passEnd = 54.6;
  let passShadow = 0;
  if (cycleT >= passStart && cycleT <= passEnd) {
    const u = (cycleT - passStart) / (passEnd - passStart);
    const front = lerp(16.0, -16.0, u);
    const diag = x * 0.75 - z * 0.66;
    const band = Math.exp(-((diag - front) * (diag - front)) / 78.0);
    const env = Math.sin(u * Math.PI);
    passShadow = band * env * 0.78;
  }
  return clamp(ambientCloud + passShadow, 0, 0.88);
}

/**
 * Rain intensity [0.22 .. 0.92] oscillating slowly so it is always a sunshower,
 * dipping softly around t = 52.5..58.5s (when the faint rainbow appears) and around t = 65..78s (cat stroll!).
 */
export function evalRainIntensity(t) {
  // Smooth multi-sine oscillation keeping rain gentle and organic
  const slowWave = 0.56 + 0.24 * Math.sin(t * 0.115 + 0.6) + 0.10 * Math.cos(t * 0.23);
  // Dedicated calm sun-break window at t = 52.2..59.0s (repeats every 64s) for faint rainbow
  const c = t % 64.0;
  const rainbowDip = smoothstep(51.2, 53.6, c) * (1.0 - smoothstep(57.5, 60.2, c));
  return clamp(slowWave - rainbowDip * 0.34, 0.20, 0.92);
}

/**
 * Faint anime rainbow opacity [0..1] appearing briefly when rain eases.
 */
export function evalRainbowOpacity(t) {
  const c = t % 64.0;
  const windowEnv = smoothstep(52.0, 54.2, c) * (1.0 - smoothstep(57.8, 60.6, c));
  const rain = evalRainIntensity(t);
  const lightness = 1.0 - smoothstep(0.26, 0.54, rain);
  return clamp(windowEnv * (0.65 + 0.35 * lightness), 0, 1);
}

/**
 * Daytime lighthouse brief activation when the thicker passing cloud dims the harbor.
 */
export function evalLighthouseFlash(t) {
  const c = t % 64.0;
  const env = smoothstep(49.8, 51.0, c) * (1.0 - smoothstep(52.6, 54.0, c));
  return clamp(env, 0, 1);
}

/**
 * Shared analytical harbor water height matching the vertex/fragment wave field.
 */
export function evalWaveHeight(x, z, t) {
  const w1 = Math.sin(x * 0.62 + z * 0.44 + t * 1.45) * 0.032;
  const w2 = Math.cos(x * 0.95 - z * 0.72 + t * 1.92) * 0.020;
  const w3 = Math.sin(x * 1.65 + z * 1.35 - t * 2.40) * 0.011;
  const gust = evalLocalWind(x, z, t);
  const gustRipple = Math.sin(x * 2.8 - z * 1.4 + t * 4.2) * 0.012 * Math.max(0, gust - 0.3);
  return w1 + w2 + w3 + gustRipple;
}
