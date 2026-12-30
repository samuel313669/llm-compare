import * as THREE from 'three';

/**
 * Clear Sky Waterpark — Unified Summer Anime Color Palette & Deterministic Utilities
 * High-key, clean, saturated summer anime colors:
 * Primary: Warm White & Bright Cyan-Sky Blue
 * Accents: Lemon Yellow, Mint Green, Sakura Pink, Soft Lavender
 */
export const PALETTE = {
  // Primary architecture & paint
  whiteWarm: 0xfbfcff,
  whitePure: 0xffffff,
  whiteCream: 0xf7f5ef,
  skyBlue: 0x26b4ff,
  skyLight: 0x70d4ff,
  skyDeep: 0x1088e2,
  skyPale: 0xd9f3ff,

  // Accent palette (strictly harmonized)
  lemon: 0xffe247,
  lemonLight: 0xfff18a,
  lemonDeep: 0xffc626,
  mint: 0x3ce0ad,
  mintLight: 0x8df3d2,
  mintDeep: 0x1dbf92,
  sakura: 0xff7da6,
  sakuraLight: 0xffb3cb,
  sakuraDeep: 0xf45688,
  lavender: 0xa88bff,
  lavenderLight: 0xd0c1ff,
  coralOrange: 0xff9a4d,

  // Black hole slide (luminous deep anime indigo, never muddy black)
  blackHole: 0x343b78,
  blackHoleRim: 0x4b55a8,

  // Surfaces & Tiles
  plazaTileLight: 0xf4f7fb,
  plazaTileAlt: 0xe6f1fa,
  plazaBlue: 0x38b6ff,
  poolTileLight: 0xd7f6ff,
  poolTileCyan: 0x8be9ff,
  poolTileDeep: 0x45c8f5,
  poolRimWhite: 0xf5f9fc,

  // Beach, Wood, Rock
  sandLight: 0xfbf1dc,
  sandMid: 0xf5e5c4,
  sandWet: 0xdec89c,
  woodLight: 0xe8c494,
  woodMid: 0xd8ac74,
  woodDark: 0xb88954,
  rockLight: 0xc2c7cf,
  rockMid: 0xa6aeb9,
  rockDark: 0x848f9f,
  rockWet: 0x6f7f96,

  // Foliage (bright yellow-green sunlit -> lush emerald)
  grassBright: 0x83de59,
  grassMid: 0x5cc94c,
  grassLush: 0x43b24e,
  palmLight: 0x79dc52,
  palmMid: 0x4bc44a,
  palmDeep: 0x2ea552,
  trunkLight: 0xc49567,
  trunkDark: 0xa6784e,

  // Flowers
  flowerPink: 0xff76a8,
  flowerYellow: 0xffe44d,
  flowerBlue: 0x58c6ff,
  flowerWhite: 0xffffff,

  // Metal / Glass / Foam
  metalChrome: 0xdcebf7,
  glassTint: 0x88dcff,
  foamWhite: 0xeffcff,
  waterShallow: 0x45f0ff,
  waterDeep: 0x0f8cf0,
  onsenWater: 0x5df2de,

  // Distant environment
  cityWhite: 0xf3f7fc,
  cityBlue: 0xbde0fa,
  hillGreen1: 0x64c868,
  hillGreen2: 0x4eb362,
  roadLight: 0xe9eef4,
  roadLine: 0xffffff,
};

// Reusable color helper cache
const _color = new THREE.Color();

export function hexToRGB(hex) {
  _color.setHex(hex);
  return [_color.r, _color.g, _color.b];
}

// Deterministic seeded PRNG (Mulberry32)
export function createRNG(seed = 792026) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic stateless hash in [0, 1)
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Snap value to 0.25m or 0.125m voxel grid
export function snap(v, step = 0.25) {
  return Math.round(v / step) * step;
}

// Global park lighting constants (bright midsummer early afternoon ~1:30 PM)
export const SUN_DIR = new THREE.Vector3(0.52, 0.80, 0.42).normalize();
export const SKY_HORIZON_COLOR = new THREE.Color(0xdcf6ff);
export const SKY_ZENITH_COLOR = new THREE.Color(0x1f8af5);
export const SHADOW_TINT_COLOR = new THREE.Color(0x8fb5ea);
export const BOUNCE_CYAN_COLOR = new THREE.Color(0x7beeff);
