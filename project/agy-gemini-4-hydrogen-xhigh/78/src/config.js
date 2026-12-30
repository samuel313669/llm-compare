import * as THREE from 'three';

/**
 * Global coordinate convention (facing from +Z toward -Z):
 * - +Y: Up
 * - -Z: 12 o'clock (back)
 * - +Z: 6 o'clock (front)
 * - -X: 9 o'clock (left)
 * - +X: 3 o'clock (right)
 */

export function clockPosition(hour, radius, y = 0) {
  const angle = (hour / 12) * Math.PI * 2;
  return new THREE.Vector3(
    Math.sin(angle) * radius,
    y,
    -Math.cos(angle) * radius
  );
}

export const PALETTE = {
  whiteStone: 0xf0eadc,
  warmStone: 0xe2d6be,
  weatheredStone: 0xc5bca9,
  darkStone: 0x8d877c,
  copperPatina: 0x4b8f83,
  copperLight: 0x62a99c,
  terracotta: 0xc06d52,
  terracottaDark: 0x99503b,
  gold: 0xe2b75b,
  goldBright: 0xffd77a,
  crystalCyan: 0x8de7ff,
  crystalEmissive: 0x49c6ff,
  orbCore: 0xe9fbff,
  rockTop: 0x776d63,
  rockMid: 0x665e56,
  rockBase: 0x4e4845,
  moss: 0x5c7f4d,
  cypress: 0x355a3b,
  olive: 0x67834e,
  vine: 0x4f7843,
  flowerPink: 0xd97d8e,
  flowerGold: 0xebb854,
  woodOld: 0x7d6148,
  woodDark: 0x59422f,
  ironDark: 0x393d47,
  water: 0x66b8d9,
  waterFoam: 0xeaf8ff,
  bannerBlue: 0x2c5686,
  bannerRed: 0xa23c37,
  bannerGold: 0xe0b553,
  sunColor: 0xffd699,
  skyZenith: 0x4d77b8,
  skyHorizon: 0xf4c794,
  shadowViolet: 0x596ba6,
};

export const MAIN_ISLAND = {
  center: new THREE.Vector3(0, 0, 0),
  outerDeckY: 0,
  outerRadius: 52.0,
  wallRadius: 50.2,
  wallHeight: 5.4,
  midTerraceY: 4.0,
  sanctuaryDeckY: 14.0,
  sanctuaryCenter: new THREE.Vector3(0, 14.0, -10.0),
  reservoirPos: new THREE.Vector3(-1.5, 17.5, -28.5),
  rockBottomY: -62.0,
  crystalTipY: -70.0,
  cloudSeaY: -74.0,
};

/**
 * 6 Satellite islands positioned strictly per clock face relative to Panorama view (+Z front, -Z back).
 */
export const SATELLITE_ISLANDS = {
  airship: {
    id: 'airship',
    name: '飞艇港岛',
    hour: 8.15,
    radius: 110,
    y: 0.0,
    deckRadius: 17.5,
    rockDepth: 32,
    pos: clockPosition(8.15, 110, 0.0),
    mainLanding: new THREE.Vector3(-44.6, 0.0, 21.1),
  },
  monastery: {
    id: 'monastery',
    name: '修道院岛',
    hour: 10.1,
    radius: 106,
    y: -6.0,
    deckRadius: 17.0,
    rockDepth: 30,
    pos: clockPosition(10.1, 106, -6.0),
    mainLanding: new THREE.Vector3(-41.8, -1.5, -26.2),
  },
  waterwheel: {
    id: 'waterwheel',
    name: '水车岛',
    hour: 11.68,
    radius: 112,
    y: 22.0,
    deckRadius: 15.0,
    rockDepth: 34,
    pos: clockPosition(11.68, 112, 22.0),
    mainLanding: new THREE.Vector3(-1.5, 18.2, -28.5),
  },
  bellTower: {
    id: 'bellTower',
    name: '钟塔岛',
    hour: 2.05,
    radius: 108,
    y: 0.0,
    deckRadius: 14.0,
    rockDepth: 30,
    pos: clockPosition(2.05, 108, 0.0),
    mainLanding: new THREE.Vector3(44.2, 0.0, -23.0),
  },
  ruins: {
    id: 'ruins',
    name: '废墟岛',
    hour: 4.0,
    radius: 107,
    y: -9.0,
    deckRadius: 16.0,
    rockDepth: 29,
    pos: clockPosition(4.0, 107, -9.0),
    mainLanding: new THREE.Vector3(43.5, -4.5, 25.0),
  },
  lighthouse: {
    id: 'lighthouse',
    name: '灯塔岛',
    hour: 5.15,
    radius: 146,
    y: -16.0,
    deckRadius: 13.5,
    rockDepth: 28,
    pos: clockPosition(5.15, 146, -16.0),
    mainLanding: null, // Only connected by Outer Ring Road
  },
};

export const TINY_ISLETS = [
  { pos: new THREE.Vector3(-148, -22, -6), radius: 5.5, depth: 15, kind: 'gazebo' },
  { pos: new THREE.Vector3(-56, 8, -142), radius: 4.8, depth: 14, kind: 'tree' },
  { pos: new THREE.Vector3(134, -18, 16), radius: 5.2, depth: 15, kind: 'tree' },
  { pos: new THREE.Vector3(-34, -26, 136), radius: 4.6, depth: 13, kind: 'gazebo' },
];

export const DISTANT_SILHOUETTES = [
  { pos: new THREE.Vector3(-480, -28, -560), scale: 0.92, hasTower: true },
  { pos: new THREE.Vector3(520, -34, -520), scale: 0.82, hasTower: false },
  { pos: new THREE.Vector3(40, -22, -680), scale: 1.08, hasTower: true },
];

/**
 * Deterministic PRNG (Mulberry32) so procedural geometry & animations stay identical across runs.
 */
export function createRng(seed = 78001) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2D(xi, yi);
  const b = hash2D(xi + 1, yi);
  const c = hash2D(xi, yi + 1);
  const d = hash2D(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2D(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}
