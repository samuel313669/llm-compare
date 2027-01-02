import * as THREE from 'three';
import { glowTexture, sprite } from './utils.js';

/* Art-direction palette: warm autumn with cool blue-violet shadows. */
export const PAL = {
  // nature
  moss: 0x6f9446,
  mossDark: 0x4f7339,
  mossLight: 0x93b458,
  mossYellow: 0xa9b552,
  sand: 0xeee2c6,
  sandShade: 0xd9c8a4,
  sandLine: 0xcdb98f,
  gravel: 0xcfc6b2,
  gravelDark: 0xa99f8b,
  stone: 0x9c988d,
  stoneLight: 0xbdb6a5,
  stoneDark: 0x6e6b66,
  stoneWarm: 0xafa391,
  stoneBlue: 0x8e9499,
  slater: 0x6a707a,
  soilHumus: 0x5a4534,
  soilBrown: 0x7d5a3c,
  soilClay: 0x9a6f4a,
  soilRock: 0x8c8274,
  soilDark: 0x443529,
  // wood & architecture
  woodDark: 0x4a3427,
  woodMid: 0x6b4a33,
  woodWarm: 0x8a5a36,
  woodLight: 0xc39a64,
  woodFloor: 0xb9824c,
  woodFloorGlow: 0xd6a169,
  bambooGreen: 0x86a052,
  bambooDark: 0x56723c,
  bambooYellow: 0xc8b46a,
  plaster: 0xf3ebd8,
  plasterShade: 0xd8ceb8,
  roof: 0x3e4654,
  roofLight: 0x586273,
  roofDark: 0x2b303b,
  roofBlue: 0x4d5f76,
  tile: 0x555e6c,
  tatami: 0xd0bd7d,
  tatamiDark: 0xa8955d,
  tatamiEdge: 0x59683e,
  paper: 0xfff4d9,
  paperWarm: 0xffe6b1,
  paperGlow: 0xffd88f,
  // shrine / accent reds
  vermilion: 0xd94a2c,
  vermilionDark: 0xa83520,
  vermilionLight: 0xed6c47,
  red: 0xc9302c,
  redCloth: 0xb92f2b,
  redClothDark: 0x92241f,
  crimson: 0xb62a24,
  gold: 0xe4b54a,
  goldLight: 0xf7dc86,
  goldDeep: 0xb9872a,
  brass: 0xc9973b,
  brassLight: 0xf1cb6e,
  brassDark: 0x8d6a2a,
  iron: 0x4f5864,
  ironLight: 0x7a8591,
  zinc: 0x9da9b0,
  copper: 0xb5763c,
  // autumn leaves
  mapleRed: 0xcb3b2b,
  mapleOrange: 0xe2702f,
  mapleDeep: 0xa62823,
  mapleScarlet: 0xe04a2b,
  mapleGold: 0xe8933a,
  ginkgo: 0xe9b52f,
  ginkgoLight: 0xf7d65c,
  ginkgoDeep: 0xc9901c,
  ginkgoPale: 0xfbe58f,
  persimmon: 0xe8822a,
  persimmonLeaf: 0x7c8a4a,
  pine: 0x3f6a47,
  pineDark: 0x2c5038,
  cedar: 0x35583f,
  cedarDark: 0x264334,
  cedarLight: 0x4b7050,
  camellia: 0xe98ea6,
  camelliaDark: 0x3e6644,
  nandinaBerry: 0xcf3528,
  nandinaLeaf: 0x5b7f4b,
  bambooLeaf: 0x7fa04e,
  grass: 0x91a85a,
  pampas: 0xe6dcc0,
  pampasWarm: 0xf2e6c8,
  // flowers
  rose: 0xe0452d,
  rosePink: 0xea7e8f,
  ranunculus: 0xf08a2c,
  ranunculusCream: 0xf7e3b8,
  anemone: 0x4f6bc9,
  anemonePurple: 0x7a58b8,
  dahlia: 0xd23a3a,
  dahliaOrange: 0xed7b2d,
  cosmos: 0xf3a1b8,
  cosmosWhite: 0xfbf1e6,
  chrysYellow: 0xf2c33b,
  chrysWhite: 0xfaf3df,
  chrysPurple: 0x8f62b8,
  lavender: 0x9a7fd1,
  lavenderDeep: 0x7760b8,
  // water & sweets
  water: 0x5cb7d8,
  waterDeep: 0x2f7fa8,
  waterLight: 0xa5e2ee,
  jelly: 0x79d0e8,
  jellyLight: 0xb8ecf6,
  jellyDeep: 0x3e9cc4,
  lime: 0x9ccb3b,
  limeLight: 0xcbe86c,
  limePulp: 0xe1ee95,
  limeRind: 0x6fa22e,
  starfruit: 0xf2d247,
  blueberry: 0x40467f,
  blueberryDark: 0x2c315f,
  mint: 0x4fa06b,
  mintLight: 0x7cc48b,
  crust: 0xda9b50,
  crustDark: 0xb5752f,
  crustLight: 0xf1c077,
  crustPale: 0xf6d79f,
  cream: 0xfff4de,
  sugar: 0xfdf7ea,
  koiRed: 0xe2492e,
  koiWhite: 0xf8f2e6,
  koiGold: 0xe9a12e,
  koiBlack: 0x37333c,
  turtle: 0x6b8b4a,
  turtleShell: 0x4f6a3c,
  dragonfly: 0xd93c2a,
  dragonflyWing: 0xffe9d6,
  // interior
  starBlue: 0x8fd8ff,
  starBlueDeep: 0x4a9fe8,
  starGold: 0xffdf9a,
  starCore: 0xd9f2ff,
  brassGlow: 0xffe2a0,
  lacquer: 0x2c2024,
  lacquerRed: 0x9e2b22,
  cushion: 0x7c3c4e,
  cushionBlue: 0x3f587c,
  cushionGreen: 0x59704d,
  bookRed: 0x9a3b2c,
  bookBlue: 0x3c5778,
  bookGreen: 0x4d6b4a,
  bookCream: 0xe9dab8,
  sky: 0xa8cfe9,
  skyTop: 0x74aedb,
  skyHorizon: 0xfae8c8,
  cloud: 0xfff6e6,
  sun: 0xffd68c,
  sunWarm: 0xffb768,
  shadowTint: 0x4d4c7a,
  outline: 0x2c2336,
};

function makeRamp(steps) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => {
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/* Three-step cel ramp — purposely gentle so flat colors stay readable. */
export const RAMP = makeRamp([118, 186, 255]);
export const RAMP_SOFT = makeRamp([160, 214, 255]);
export const RAMP_HARD = makeRamp([76, 170, 255]);

export function createMaterialLib() {
  const cache = new Map();
  const unique = [];

  function toon(color, opts = {}) {
    const {
      map = null, emissive = null, emissiveIntensity = 1, side = THREE.FrontSide,
      transparent = false, opacity = 1, gradientMap = null, vertexColors = false,
      alphaTest = 0, depthWrite = true, fog = true, flatShading = false,
    } = opts;
    const key = !map ? `t|${color}|${emissive}|${emissiveIntensity}|${side}|${transparent}|${opacity}|${gradientMap ? gradientMap.uuid.slice(0, 6) : 'def'}|${vertexColors}|${alphaTest}|${depthWrite}|${fog}|${flatShading}` : null;
    if (key && cache.has(key)) return cache.get(key);
    const params = {
      color,
      gradientMap: gradientMap || RAMP,
      side,
      transparent,
      opacity,
      vertexColors,
      alphaTest,
      depthWrite,
      fog,
    };
    if (map) params.map = map;
    if (emissive !== null) {
      params.emissive = emissive;
      params.emissiveIntensity = emissiveIntensity;
    }
    const m = new THREE.MeshToonMaterial(params);
    if (key) cache.set(key, m); else unique.push(m);
    return m;
  }

  function basic(color, opts = {}) {
    const {
      map = null, side = THREE.FrontSide, transparent = false, opacity = 1,
      depthWrite = true, blending = THREE.NormalBlending, alphaTest = 0, fog = true,
      toneMapped = true,
    } = opts;
    const key = `b|${color}|${map ? map.uuid.slice(0, 6) : ''}|${side}|${transparent}|${opacity}|${depthWrite}|${blending}|${alphaTest}|${fog}`;
    if (cache.has(key)) return cache.get(key);
    const params = { color, side, transparent, opacity, depthWrite, blending, alphaTest, fog, toneMapped };
    if (map) params.map = map;
    const m = new THREE.MeshBasicMaterial(params);
    cache.set(key, m);
    return m;
  }

  function glow(color, opacity = 1) {
    return basic(color, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  }

  function glass(color, opacity = 0.3) {
    return basic(color, { transparent: true, opacity, depthWrite: false });
  }

  /* glowing sprite shortcut */
  function addGlow(parent, color, x, y, z, scale, opacity = 1, order = 6) {
    return sprite(parent, glowTexture(), color, x, y, z, scale, { opacity, order, depthTest: true });
  }

  return { toon, basic, glow, glass, addGlow, cache, unique };
}