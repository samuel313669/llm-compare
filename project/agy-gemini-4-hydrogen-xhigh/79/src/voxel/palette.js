// Unified Summer Anime Palette & Material Registry for Skyline Waterpark
// Primary: warm white + cyan-tinted sky blue
// Accents: lemon yellow, mint green, sakura pink, soft lavender + rainbow slide accents

export const MAT_GROUPS = {
  PAINT: 'paint',       // Matte architectural paint (white, sky blue, signage frames)
  TILE: 'tile',         // Glazed pool & plaza tiles (grout lines, wet sheen)
  SLIDE: 'slide',       // Glossy wet fiberglass slides (saturated color, strong clearcoat/specular)
  GLASS: 'glass',       // Transparent acrylic slide tubes & window glass
  WOOD: 'wood',         // Warm boardwalks, cabanas, hot spring decks
  SAND: 'sand',         // Cream-white granular beach sand
  ROCK: 'rock',         // Warm gray faceted mountain rock & cliffs
  FOLIAGE: 'foliage',   // Lush yellow-green to emerald tropical trees & shrubs
  METAL: 'metal',       // Brushed white/chrome railings, ladders, tower trusses
  EMISSIVE: 'emissive', // Glowing tunnel crystals, LED strips, rank lamps, shop neon
};

class PaletteRegistry {
  constructor() {
    this.entries = [null]; // index 0 = air
    this.keyToId = new Map();
  }

  register(hex, group = MAT_GROUPS.PAINT, options = {}) {
    const cleanHex = typeof hex === 'number' ? hex : parseInt(String(hex).replace('#', ''), 16);
    const wet = options.wet ? 1 : 0;
    const emissiveBoost = options.emissiveBoost ?? 1.0;
    const key = `${cleanHex}_${group}_${wet}_${emissiveBoost}`;
    if (this.keyToId.has(key)) {
      return this.keyToId.get(key);
    }
    const id = this.entries.length;
    if (id >= 65535) {
      throw new Error('Palette capacity exceeded');
    }
    const r = ((cleanHex >> 16) & 255) / 255;
    const g = ((cleanHex >> 8) & 255) / 255;
    const b = (cleanHex & 255) / 255;
    this.entries.push({
      id,
      hex: cleanHex,
      r,
      g,
      b,
      group,
      wet: Boolean(wet),
      isGlass: group === MAT_GROUPS.GLASS,
      emissiveBoost,
    });
    this.keyToId.set(key, id);
    return id;
  }

  get(id) {
    return this.entries[id] || null;
  }
}

export const palette = new PaletteRegistry();

// Named semantic palette IDs for consistent whole-park art direction
export const PAL = {
  // Warm whites & grays (Architectural / Gate / Towers / Furniture)
  WHITE_WARM: palette.register(0xfafbfd, MAT_GROUPS.PAINT),
  WHITE_COOL: palette.register(0xf1f6fb, MAT_GROUPS.PAINT),
  WHITE_TRIM: palette.register(0xe3edf7, MAT_GROUPS.PAINT),
  GRAY_LIGHT: palette.register(0xcbd8e6, MAT_GROUPS.PAINT),
  METAL_WHITE: palette.register(0xf4f8fc, MAT_GROUPS.METAL),
  METAL_BLUE: palette.register(0xbae6fd, MAT_GROUPS.METAL),
  METAL_SILVER: palette.register(0xdce7f2, MAT_GROUPS.METAL),

  // Sky Blues (Park Signature)
  SKY_BRIGHT: palette.register(0x38bdf8, MAT_GROUPS.PAINT),
  SKY_CYAN: palette.register(0x22b8cf, MAT_GROUPS.PAINT),
  SKY_DEEP: palette.register(0x0284c7, MAT_GROUPS.PAINT),
  SKY_PALE: palette.register(0xbae6fd, MAT_GROUPS.PAINT),
  SKY_ICE: palette.register(0xe0f2fe, MAT_GROUPS.PAINT),

  // Accents (Lemon Yellow, Mint Green, Sakura Pink, Soft Lavender)
  YELLOW_LEMON: palette.register(0xfde047, MAT_GROUPS.PAINT),
  YELLOW_GOLD: palette.register(0xfacc15, MAT_GROUPS.PAINT),
  MINT_LIGHT: palette.register(0x6ee7b7, MAT_GROUPS.PAINT),
  MINT_BRIGHT: palette.register(0x34d399, MAT_GROUPS.PAINT),
  PINK_SAKURA: palette.register(0xf9a8d4, MAT_GROUPS.PAINT),
  PINK_CORAL: palette.register(0xf472b6, MAT_GROUPS.PAINT),
  LAVENDER: palette.register(0xc4b5fd, MAT_GROUPS.PAINT),
  CORAL_RED: palette.register(0xfb7185, MAT_GROUPS.PAINT),
  ORANGE_SUN: palette.register(0xfb923c, MAT_GROUPS.PAINT),

  // Glazed Tiles (Plaza, Walkways, Pool Walls, Pool Floors)
  TILE_WHITE: palette.register(0xf6fafd, MAT_GROUPS.TILE),
  TILE_CREAM: palette.register(0xf7f5ec, MAT_GROUPS.TILE),
  TILE_SKY: palette.register(0x5bc8f8, MAT_GROUPS.TILE),
  TILE_SKY_PALE: palette.register(0xa5e4fd, MAT_GROUPS.TILE),
  TILE_AQUA_SHALLOW: palette.register(0x6fe3f0, MAT_GROUPS.TILE, { wet: true }),
  TILE_AQUA_MID: palette.register(0x29b6e2, MAT_GROUPS.TILE, { wet: true }),
  TILE_BLUE_DEEP: palette.register(0x1386c8, MAT_GROUPS.TILE, { wet: true }),
  TILE_MINT: palette.register(0x64dfbe, MAT_GROUPS.TILE, { wet: true }),
  TILE_YELLOW: palette.register(0xfde667, MAT_GROUPS.TILE),
  TILE_CORAL: palette.register(0xfda4af, MAT_GROUPS.TILE),
  TILE_SPA_STONE: palette.register(0xdfd5c5, MAT_GROUPS.TILE, { wet: true }),

  // Glossy Fiberglass Slides
  SLIDE_WHITE: palette.register(0xf8fbff, MAT_GROUPS.SLIDE),
  SLIDE_SKY: palette.register(0x29b6f6, MAT_GROUPS.SLIDE),
  SLIDE_CYAN: palette.register(0x06b6d4, MAT_GROUPS.SLIDE),
  SLIDE_YELLOW: palette.register(0xfacc15, MAT_GROUPS.SLIDE),
  SLIDE_LEMON: palette.register(0xfde047, MAT_GROUPS.SLIDE),
  SLIDE_MINT: palette.register(0x2dd4bf, MAT_GROUPS.SLIDE),
  SLIDE_GREEN: palette.register(0x4ade80, MAT_GROUPS.SLIDE),
  SLIDE_PINK: palette.register(0xf472b6, MAT_GROUPS.SLIDE),
  SLIDE_CORAL: palette.register(0xfb7185, MAT_GROUPS.SLIDE),
  SLIDE_ORANGE: palette.register(0xfb923c, MAT_GROUPS.SLIDE),
  SLIDE_LAVENDER: palette.register(0xa78bfa, MAT_GROUPS.SLIDE),
  SLIDE_NAVY: palette.register(0x1e293b, MAT_GROUPS.SLIDE),

  // Transparent Acrylic & Window Glass
  GLASS_CLEAR: palette.register(0xdcf6ff, MAT_GROUPS.GLASS),
  GLASS_CYAN: palette.register(0x9be7ff, MAT_GROUPS.GLASS),
  GLASS_PINK: palette.register(0xfbcfe8, MAT_GROUPS.GLASS),
  GLASS_YELLOW: palette.register(0xfef08a, MAT_GROUPS.GLASS),
  GLASS_WINDOW: palette.register(0x7dd3fc, MAT_GROUPS.GLASS),

  // Wood, Sand, Rock
  WOOD_LIGHT: palette.register(0xe9c496, MAT_GROUPS.WOOD),
  WOOD_WARM: palette.register(0xd4a373, MAT_GROUPS.WOOD),
  WOOD_DARK: palette.register(0xb07d4f, MAT_GROUPS.WOOD),
  WOOD_TRUNK: palette.register(0xb88b61, MAT_GROUPS.WOOD),
  WOOD_TRUNK_DARK: palette.register(0x9a7048, MAT_GROUPS.WOOD),

  SAND_LIGHT: palette.register(0xf9efe0, MAT_GROUPS.SAND),
  SAND_MID: palette.register(0xf3e4c9, MAT_GROUPS.SAND),
  SAND_WET: palette.register(0xe2cca4, MAT_GROUPS.SAND, { wet: true }),

  ROCK_LIGHT: palette.register(0xb5afa5, MAT_GROUPS.ROCK),
  ROCK_MID: palette.register(0x9c968b, MAT_GROUPS.ROCK),
  ROCK_DARK: palette.register(0x7f7a70, MAT_GROUPS.ROCK),
  ROCK_WET: palette.register(0x686a6d, MAT_GROUPS.ROCK, { wet: true }),

  // Foliage & Grass & Flowers
  GRASS_SUN: palette.register(0x9ae64e, MAT_GROUPS.FOLIAGE),
  GRASS_MID: palette.register(0x67d251, MAT_GROUPS.FOLIAGE),
  GRASS_SHADE: palette.register(0x37b86e, MAT_GROUPS.FOLIAGE),
  PALM_SUN: palette.register(0x8ee247, MAT_GROUPS.FOLIAGE),
  PALM_MID: palette.register(0x47c95d, MAT_GROUPS.FOLIAGE),
  PALM_DEEP: palette.register(0x16a374, MAT_GROUPS.FOLIAGE),
  BUSH_TEAL: palette.register(0x20b992, MAT_GROUPS.FOLIAGE),

  FLOWER_PINK: palette.register(0xf472b6, MAT_GROUPS.FOLIAGE),
  FLOWER_YELLOW: palette.register(0xfde047, MAT_GROUPS.FOLIAGE),
  FLOWER_CORAL: palette.register(0xfb7185, MAT_GROUPS.FOLIAGE),
  FLOWER_LAVENDER: palette.register(0xc4b5fd, MAT_GROUPS.FOLIAGE),
  FLOWER_WHITE: palette.register(0xffffff, MAT_GROUPS.FOLIAGE),

  // Emissive Accents (Crystals, LEDs, Rank Lamps)
  EMIT_CYAN: palette.register(0x38f2ff, MAT_GROUPS.EMISSIVE, { emissiveBoost: 1.5 }),
  EMIT_PINK: palette.register(0xff79c6, MAT_GROUPS.EMISSIVE, { emissiveBoost: 1.4 }),
  EMIT_GOLD: palette.register(0xffe047, MAT_GROUPS.EMISSIVE, { emissiveBoost: 1.4 }),
  EMIT_MINT: palette.register(0x52ffb8, MAT_GROUPS.EMISSIVE, { emissiveBoost: 1.4 }),
  EMIT_WHITE: palette.register(0xffffff, MAT_GROUPS.EMISSIVE, { emissiveBoost: 1.3 }),
};
