// Unified summer anime palette & material definitions for Clear Sky Water Park.
// Colors are authored as hex strings and converted to [r, g, b] in 0..1 sRGB.

export const MAT = {
  MATTE: 0,      // Sand, grass, plaster, general voxel
  GLOSSY: 1,     // Wet fiberglass slides, lacquered white trim
  TILE: 2,       // Glazed ceramic pool rim & plaza tiles
  WOOD: 3,       // Warm timber decking & pergolas
  ROCK: 4,       // Warm grey-blue mountain rock
  EMISSIVE: 5,   // Glowing crystals, LED rings, countdown lights
  FOLIAGE: 6,    // Swaying palm fronds & shrubs
  FABRIC: 7,     // Umbrellas, bunting flags, cabana curtains, windsock
  METAL: 8,      // Handrails, frames, baskets
};

export function hexToRgb(hex) {
  const n = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const PAL = {
  // Primary architecture colors (warm pure white + bright slightly-cyan sky blue)
  white:       hexToRgb('#F8FBFE'),
  whiteWarm:   hexToRgb('#F4F1EA'),
  whiteSoft:   hexToRgb('#E7F0F7'),
  trimBlue:    hexToRgb('#C8EAFC'),
  skyBlue:     hexToRgb('#31B2F4'),
  skyLight:    hexToRgb('#6ED2FA'),
  skyDeep:     hexToRgb('#1A82CA'),
  navyAccent:  hexToRgb('#1C5A8E'),

  // Sweet anime summer accents
  lemon:       hexToRgb('#FFE14D'),
  lemonSoft:   hexToRgb('#FFF096'),
  mint:        hexToRgb('#41DFB1'),
  mintSoft:    hexToRgb('#8EF1D4'),
  pink:        hexToRgb('#FF8EB3'),
  pinkSoft:    hexToRgb('#FFC2D6'),
  lavender:    hexToRgb('#B49DF7'),
  lavenderSoft:hexToRgb('#D5C8FB'),
  coral:       hexToRgb('#FF7A66'),
  apricot:     hexToRgb('#FFAE52'),

  // Ground, plaza, beach, wood, rock
  plazaLight:  hexToRgb('#F5F9FC'),
  plazaTile:   hexToRgb('#DFEEF8'),
  plazaWave:   hexToRgb('#7FD4FA'),
  poolWall:    hexToRgb('#DDF3FD'),
  poolFloor:   hexToRgb('#7CDFF6'),
  poolFloorDeep: hexToRgb('#49BBE8'),
  sand:        hexToRgb('#F7E8C9'),
  sandWarm:    hexToRgb('#ECD7B0'),
  sandWet:     hexToRgb('#D8C097'),
  woodLight:   hexToRgb('#E8C594'),
  woodMid:     hexToRgb('#D2A66E'),
  woodDark:    hexToRgb('#B28551'),
  rockLight:   hexToRgb('#A9B8C4'),
  rockMid:     hexToRgb('#8B9DAA'),
  rockDark:    hexToRgb('#6B7E8E'),
  rockWet:     hexToRgb('#596E82'),
  asphalt:     hexToRgb('#8C9AA8'),
  asphaltMark: hexToRgb('#F2F6FA'),

  // Foliage (warm sunlit yellow-green to cool emerald shadows)
  grassLight:  hexToRgb('#8BE064'),
  grassMid:    hexToRgb('#5EC962'),
  grassDark:   hexToRgb('#3FA85B'),
  palmLight:   hexToRgb('#7BD957'),
  palmMid:     hexToRgb('#44BD5E'),
  palmDark:    hexToRgb('#2A9454'),
  trunkLight:  hexToRgb('#C89E70'),
  trunkDark:   hexToRgb('#9F7750'),
  flowerPink:  hexToRgb('#FF89B4'),
  flowerYel:   hexToRgb('#FFE04F'),
  flowerWhite: hexToRgb('#FFFFFF'),
  flowerLav:   hexToRgb('#C4A8FA'),

  // Special props & dark interiors
  blackHole:   hexToRgb('#2C2B54'),
  blackHoleIn: hexToRgb('#3F3D75'),
  crystalCyan: hexToRgb('#63F3FF'),
  crystalPink: hexToRgb('#FF84E8'),
  crystalYel:  hexToRgb('#FFE96A'),
  glassWindow: hexToRgb('#9AE3FF'),
  metal:       hexToRgb('#C8D6E2'),
  metalDark:   hexToRgb('#879CB0'),
  tire:        hexToRgb('#3A4656'),
  cityWallA:   hexToRgb('#EAF5FC'),
  cityWallB:   hexToRgb('#CAE5F8'),
  cityRoof:    hexToRgb('#85C4EE'),
  cruiseHull:  hexToRgb('#FAFCFF'),
  cruiseStripe:hexToRgb('#299CE8'),
  redLife:     hexToRgb('#FF5B63'),
  iceCream1:   hexToRgb('#FF9EC2'),
  iceCream2:   hexToRgb('#FFF2C6'),
  iceCream3:   hexToRgb('#7AEAC6'),
  cone:        hexToRgb('#E6B274'),
};

export const RAINBOW_LANES = [
  PAL.pink,
  PAL.coral,
  PAL.lemon,
  PAL.mint,
  PAL.skyBlue,
  PAL.lavender,
];

export const UMBRELLA_CYCLE = [
  PAL.skyBlue,
  PAL.white,
  PAL.lemon,
  PAL.mint,
  PAL.pink,
];

export const CABANA_ROOFS = [
  PAL.skyLight,
  PAL.lemonSoft,
  PAL.mintSoft,
  PAL.pinkSoft,
];

export const FLOAT_COLORS = [
  PAL.pink,
  PAL.lemon,
  PAL.mint,
  PAL.skyBlue,
  PAL.apricot,
  PAL.lavender,
  PAL.coral,
];

export function rgbTint(rgb, mul) {
  return [
    Math.min(1, rgb[0] * mul),
    Math.min(1, rgb[1] * mul),
    Math.min(1, rgb[2] * mul),
  ];
}
