export const VS = 0.25;
export const VS_SMALL = 0.125;

export const C = {
  white: 0xf7fbff,
  whiteWarm: 0xfff8ee,
  sky: 0x5ec8f2,
  skyDeep: 0x3aafdf,
  tile: 0xe8f4fb,
  tileWet: 0xc5e4f2,
  grout: 0xd5e6f0,
  yellow: 0xffe066,
  mint: 0x7ee0c0,
  pink: 0xffb3c7,
  purple: 0xc9b6f0,
  lemon: 0xfff08a,
  sand: 0xf3ead2,
  sandDark: 0xe6d8b8,
  wood: 0xe2c49a,
  woodDark: 0xc9a678,
  rock: 0xb09a82,
  rockWet: 0x8a7664,
  grass: 0x62c24e,
  grassDeep: 0x3d9a40,
  leaf: 0x3cb86a,
  leafLite: 0x8ed85a,
  leafDark: 0x2a9a58,
  palm: 0x8b6a3e,
  flowerR: 0xff7a9a,
  flowerY: 0xffd24a,
  flowerP: 0xd4a0f0,
  poolFloor: 0x7ad4e8,
  poolDeep: 0x3aa8d0,
  riverBed: 0x6ecce0,
  metal: 0xdfe8ee,
  glass: 0xb8ecff,
  darkTube: 0x2a3558,
  star: 0xfff4b0,
  orange: 0xffb060,
  coral: 0xff8a7a,
  navy: 0x4a7aa8,
  foam: 0xf4feff,
  city: 0xeaf4fb,
  cityBlue: 0xc5def0,
  fence: 0xf4f8fb,
  shade: 0xfff4d8,
  curtain: 0xfffefe,
  screen: 0x1a3048,
  lightOn: 0xfff2a0,
  crystal: 0xa8f0ff,
  rainbow: [0xff6b7a, 0xffb060, 0xffe066, 0x7ee0c0, 0x5ec8f2, 0xc9b6f0],
  umbrellas: [0x5ec8f2, 0xffe066, 0x7ee0c0, 0xffb3c7, 0xffffff],
  cabanas: [0x5ec8f2, 0xffe066, 0x7ee0c0, 0xffb3c7],
};

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function hexToRgb(hex) {
  return {
    r: srgbToLinear(((hex >> 16) & 255) / 255),
    g: srgbToLinear(((hex >> 8) & 255) / 255),
    b: srgbToLinear((hex & 255) / 255),
  };
}

export function jitterColor(hex, ix, iy, iz, amp = 0.035) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453;
  const f = (n - Math.floor(n) - 0.5) * amp;
  const { r, g, b } = hexToRgb(hex);
  return {
    r: Math.min(1, Math.max(0, r + f)),
    g: Math.min(1, Math.max(0, g + f)),
    b: Math.min(1, Math.max(0, b + f)),
  };
}
