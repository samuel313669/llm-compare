import * as THREE from 'three';

/**
 * Unified spatial constants, palette tokens, and deterministic PRNG
 * for 「秋日神社旁的观星画室」 (24 x 24 diorama square, X/Z in [-12, 12]).
 */

export const DIORAMA = {
  SIZE: 24,
  HALF: 12,
  BASE_BOTTOM_Y: -3.4,
  COURTYARD_Y: 0.0,
  ATELIER_FLOOR_Y: 1.35,
  TERRACE_Y: 3.2,
  // Main Sando axis (Torii -> flat path -> stone stairs -> Main Shrine)
  SANDO_X: 7.8,
  TORII_Z: 9.7,
  STAIRS_BOTTOM_Z: 4.2,
  STAIRS_TOP_Z: -4.0,
  SHRINE_Z: -8.6,
  // Terrace bounds (back-center + back-right)
  TERRACE_MIN_X: -2.2,
  TERRACE_MAX_X: 12.0,
  TERRACE_MIN_Z: -12.0,
  TERRACE_MAX_Z: -4.0,
  // Atelier footprint (back-left + mid-left)
  ATELIER_MIN_X: -11.2,
  ATELIER_MAX_X: -4.6,
  ATELIER_MIN_Z: -8.4,
  ATELIER_MAX_Z: -1.2,
  ATELIER_ENGAWA_FRONT_Z: 0.55,
  ATELIER_ENGAWA_RIGHT_X: -3.15,
  ATELIER_CENTER_X: -7.9,
  ATELIER_CENTER_Z: -4.8,
  // Orrery center inside Atelier
  ORRERY_POS: new THREE.Vector3(-7.6, 1.35, -4.6),
  // Sacred Ginkgo on stone terrace corner
  GINKGO_POS: new THREE.Vector3(-0.6, 3.2, -5.6),
  // Fruit Tart Dessert Pond (sliced by front edge Z = +12.0)
  POND_CENTER_X: -0.35,
  POND_CENTER_Z: 8.65,
  POND_RADIUS: 3.9,
  POND_WATER_Y: 0.04,
  POND_FLOOR_Y: -1.65,
  // Chozuya & Waterfall
  CHOZUYA_POS: new THREE.Vector3(3.6, 3.2, -5.1),
  WATERFALL_X: 1.85,
  WATERFALL_Z: -3.95,
  // Garden Gate
  GATE_POS: new THREE.Vector3(-8.4, 0.0, 10.6),
};

export const PALETTE = {
  // Ink & outlines
  inkOutline: 0x2b2030,
  shadowTint: new THREE.Color(0x4f4e84),
  rimWarm: new THREE.Color(0xffd796),
  sunWarm: new THREE.Color(0xffe1ae),

  // Foliage & autumn accents
  mapleDeep: 0xb82924,
  mapleMid: 0xd94426,
  mapleBright: 0xf06d2b,
  ginkgoGold: 0xf4be2a,
  ginkgoLight: 0xffdc5e,
  ginkgoDeep: 0xd8931a,
  pineGreen: 0x3b6346,
  cedarDark: 0x2b4b3d,
  bambooGreen: 0x5c8c4a,
  mossLight: 0x6f9a46,
  mossMid: 0x537c3b,
  mossDeep: 0x3b6032,
  pampasCream: 0xf5ebd2,
  spiderLilyRed: 0xe62c38,

  // Architecture & wood
  vermilion: 0xd43d27,
  vermilionWeathered: 0xc24833,
  woodDark: 0x4b3328,
  woodMid: 0x734d36,
  woodWarm: 0xa47148,
  woodPolished: 0x8a5b3c,
  plasterWhite: 0xf2ece1,
  roofTile: 0x3e4454,
  roofTileLight: 0x555d72,
  tatamiStraw: 0xc7bc82,
  tatamiEdge: 0x384359,
  washiPaper: 0xfff6e2,
  brassGold: 0xdfaf4d,
  copperBrown: 0x8f5538,

  // Stone & earth
  stoneLight: 0xa8a399,
  stoneMid: 0x85817a,
  stoneDark: 0x625f5b,
  whiteSand: 0xece7db,
  gravelWarm: 0xc8bfb0,
  soilHumus: 0x563d2d,
  soilLoam: 0x7a563c,
  soilSub: 0x675548,
  bedrock: 0x524c50,

  // Dessert pond & celestial accents
  tartCrust: 0xd9994a,
  tartCrustBaked: 0xb8742f,
  pondWaterTop: 0x4cc4e8,
  pondWaterDeep: 0x2277b0,
  limeGreen: 0x8fd638,
  limeRind: 0x478c28,
  starfruitGold: 0xf7d247,
  blueberry: 0x364488,
  orreryBlue: 0x68d4ff,
  orreryGold: 0xffe08a,
  redFelt: 0xc82a2a,
  lanternWarm: 0xffd07a,
};

/**
 * Mulberry32 deterministic PRNG so every tree, stone, flower and particle
 * stays 100% reproducible across sessions and video export runs.
 */
export function createRNG(seed = 752026) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Evaluate courtyard organic terrain height at (x, z),
 * cleanly depressed for stream, pond, and flat under paths/karesansui/atelier.
 */
export function getCourtyardHeight(x, z) {
  // Check pond depression
  const pdx = x - DIORAMA.POND_CENTER_X;
  const pdz = z - DIORAMA.POND_CENTER_Z;
  const pDist = Math.hypot(pdx, pdz);
  if (pDist < DIORAMA.POND_RADIUS + 0.15) {
    return -0.25;
  }

  // Stream centerline X as a gentle S-curve from waterfall (1.85, -3.95) to pond (0.25, 4.9)
  const streamT = THREE.MathUtils.clamp((z - (-4.0)) / 9.0, 0, 1);
  const streamX = getStreamCenterX(z);
  const streamHalfW = 0.72 + 0.18 * Math.sin(streamT * Math.PI);
  if (z > -4.3 && z < 5.3) {
    const dStream = Math.abs(x - streamX);
    if (dStream < streamHalfW + 0.45) {
      const k = THREE.MathUtils.smoothstep(dStream, streamHalfW * 0.45, streamHalfW + 0.45);
      return THREE.MathUtils.lerp(-0.42, 0.04, k);
    }
  }

  // Flat zones: Sando, Atelier under-platform, Karesansui, Garden entrance path
  if (x > 5.4 && x < 10.6 && z > 3.6) return 0.02; // Sando flat
  if (x < -3.0 && z < 1.2) return 0.0; // Under atelier
  if (x > -6.3 && x < -2.6 && z > 4.6 && z < 10.3) return 0.03; // Karesansui
  if (x > -9.4 && x < -7.0 && z > 1.2 && z < 11.4) return 0.02; // Gate slab path

  // Gentle mossy hummocks in the open courtyard
  const hill =
    0.11 * Math.sin(x * 0.42 + 0.7) * Math.cos(z * 0.38 - 0.5) +
    0.07 * Math.sin(x * 0.78 - z * 0.65) +
    0.09;

  // Fade down gently near outer diorama borders for clean cutaway profile
  const edgeX = Math.max(0, 1 - Math.max(0, Math.abs(x) - 10.8) / 1.2);
  const edgeZ = Math.max(0, 1 - Math.max(0, Math.abs(z) - 10.8) / 1.2);
  return Math.max(0.0, hill * edgeX * edgeZ);
}

/**
 * Stream centerline X(z) for z in [-4.2, +5.2]
 */
export function getStreamCenterX(z) {
  const t = THREE.MathUtils.clamp((z + 4.0) / 9.0, 0, 1);
  // Curves smoothly from waterfall (1.85, -4.0) past shishi-odoshi (1.3, -2.0),
  // under arched bridge (0.85, 1.0), zigzag bridge (0.35, 3.2), into pond back (0.15, 4.9)
  return 1.85 * (1 - t) + 0.15 * t + Math.sin(t * Math.PI * 1.35) * 0.28;
}
