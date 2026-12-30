// Unified Fleet Material & Color Language ("析光阶翼 / Helion-Cleft Armada")
// Every solid voxel across Flagship, Escorts, Vanguards, Shuttles, Weapons,
// Asteroids, and all 4 Interior Spaces uses materials from this coherent palette.
//
// Material tuple: { rgb: [r, g, b], rough, metal, emissive, flag }
// Special flags (aMat.w):
//   0 = Standard opaque voxel
//   1 = Asteroid internal fracture face (glows molten orange-white on cleavage)
//   2 = Weapon charging / firing emitter channel (modulated by instanceEffect.z)
//   3 = Engine nozzle inner chamber (modulated by instanceEffect.x surge)
//   4 = Animated interior energy conduit / breathing core (modulated by shader time)
//   5 = Translucent glass / holo / crystal voxel (rendered in transparent voxel pass)

export const MAT = {
  // === Primary Ceramic-Titanium Outer Armor (Broad Soft Specular) ===
  ARMOR_MAIN:   { rgb: [0.76, 0.79, 0.84], rough: 0.44, metal: 0.08, emissive: 0.0, flag: 0 },
  ARMOR_LIGHT:  { rgb: [0.87, 0.89, 0.93], rough: 0.38, metal: 0.10, emissive: 0.0, flag: 0 },
  ARMOR_MID:    { rgb: [0.61, 0.65, 0.72], rough: 0.48, metal: 0.12, emissive: 0.0, flag: 0 },
  ARMOR_WARM:   { rgb: [0.73, 0.72, 0.70], rough: 0.46, metal: 0.08, emissive: 0.0, flag: 0 },

  // === Deep Basalt-Indigo Inner Frame & Recessed Trenches (Light-Absorbing) ===
  FRAME_DARK:   { rgb: [0.14, 0.17, 0.23], rough: 0.82, metal: 0.14, emissive: 0.0, flag: 0 },
  FRAME_DEEP:   { rgb: [0.08, 0.10, 0.15], rough: 0.90, metal: 0.10, emissive: 0.0, flag: 0 },
  FRAME_RIB:    { rgb: [0.24, 0.28, 0.36], rough: 0.68, metal: 0.22, emissive: 0.0, flag: 0 },
  FRAME_SLATE:  { rgb: [0.34, 0.39, 0.48], rough: 0.58, metal: 0.25, emissive: 0.0, flag: 0 },

  // === Anodized Warm Bronze-Gold Structural Collars & Sharp Metallic Edges ===
  TRIM_BRONZE:  { rgb: [0.75, 0.56, 0.30], rough: 0.24, metal: 0.88, emissive: 0.0, flag: 0 },
  TRIM_DARK_BR: { rgb: [0.46, 0.34, 0.19], rough: 0.32, metal: 0.82, emissive: 0.0, flag: 0 },
  TRIM_STEEL:   { rgb: [0.66, 0.71, 0.78], rough: 0.20, metal: 0.90, emissive: 0.0, flag: 0 },

  // === Tactical Accent Plates (Subtle Fleet Markings / Missile Warheads) ===
  ACCENT_TEAL:  { rgb: [0.16, 0.42, 0.54], rough: 0.42, metal: 0.20, emissive: 0.0, flag: 0 },
  ACCENT_RUST:  { rgb: [0.68, 0.31, 0.18], rough: 0.45, metal: 0.18, emissive: 0.0, flag: 0 },

  // === Emissive Solid Voxels (Recessed Slits, Emitters, Core, Deck Guides) ===
  GLOW_CYAN:    { rgb: [0.22, 0.90, 1.00], rough: 0.20, metal: 0.0, emissive: 2.8, flag: 0 },
  GLOW_CYAN_HI: { rgb: [0.62, 0.97, 1.00], rough: 0.15, metal: 0.0, emissive: 4.8, flag: 0 },
  GLOW_CYAN_LO: { rgb: [0.12, 0.62, 0.82], rough: 0.30, metal: 0.0, emissive: 1.4, flag: 0 },
  GLOW_AMBER:   { rgb: [1.00, 0.62, 0.18], rough: 0.22, metal: 0.0, emissive: 2.9, flag: 0 },
  GLOW_AMBER_HI:{ rgb: [1.00, 0.82, 0.45], rough: 0.16, metal: 0.0, emissive: 4.5, flag: 0 },
  GLOW_WHITE:   { rgb: [0.92, 0.96, 1.00], rough: 0.15, metal: 0.0, emissive: 3.6, flag: 0 },

  // === Dynamic Event-Modulated Emissive Voxels ===
  WEAPON_SLOT:  { rgb: [0.28, 0.92, 1.00], rough: 0.18, metal: 0.0, emissive: 1.2, flag: 2 },
  WEAPON_AMBER: { rgb: [1.00, 0.68, 0.24], rough: 0.18, metal: 0.0, emissive: 1.3, flag: 2 },
  ENGINE_CORE:  { rgb: [0.40, 0.92, 1.00], rough: 0.15, metal: 0.0, emissive: 4.2, flag: 3 },
  CONDUIT_PULSE:{ rgb: [0.28, 0.92, 1.00], rough: 0.18, metal: 0.0, emissive: 2.6, flag: 4 },
  CORE_PLASMA:  { rgb: [0.48, 0.95, 1.00], rough: 0.12, metal: 0.0, emissive: 5.5, flag: 4 },

  // === Translucent Solid Voxels (Same 1.0 Voxel Grid Pitch!) ===
  GLASS_CYAN:   { rgb: [0.26, 0.86, 1.00], rough: 0.12, metal: 0.05, emissive: 1.3, flag: 5 },
  GLASS_AMBER:  { rgb: [1.00, 0.68, 0.22], rough: 0.12, metal: 0.05, emissive: 1.4, flag: 5 },
  GLASS_DARK:   { rgb: [0.18, 0.34, 0.48], rough: 0.10, metal: 0.10, emissive: 0.35, flag: 5 },

  // === Asteroid Rock Strata (Warm-Grey Silicate + Iron Oxide + Obsidian Veins) ===
  ROCK_LIGHT:   { rgb: [0.54, 0.49, 0.45], rough: 0.88, metal: 0.05, emissive: 0.0, flag: 0 },
  ROCK_MID:     { rgb: [0.38, 0.34, 0.32], rough: 0.92, metal: 0.08, emissive: 0.0, flag: 0 },
  ROCK_DARK:    { rgb: [0.21, 0.19, 0.20], rough: 0.95, metal: 0.12, emissive: 0.0, flag: 0 },
  ROCK_ORE:     { rgb: [0.52, 0.38, 0.28], rough: 0.72, metal: 0.36, emissive: 0.0, flag: 0 },
  ROCK_FRACTURE:{ rgb: [0.28, 0.22, 0.20], rough: 0.85, metal: 0.15, emissive: 0.0, flag: 1 },
};

// Material ID lookup array for SparseVoxelGrid (1-indexed; 0 = empty air)
export const MAT_LIST = [
  null,
  MAT.ARMOR_MAIN,     // 1
  MAT.ARMOR_LIGHT,    // 2
  MAT.ARMOR_MID,      // 3
  MAT.ARMOR_WARM,     // 4
  MAT.FRAME_DARK,     // 5
  MAT.FRAME_DEEP,     // 6
  MAT.FRAME_RIB,      // 7
  MAT.FRAME_SLATE,    // 8
  MAT.TRIM_BRONZE,    // 9
  MAT.TRIM_DARK_BR,   // 10
  MAT.TRIM_STEEL,     // 11
  MAT.ACCENT_TEAL,    // 12
  MAT.ACCENT_RUST,    // 13
  MAT.GLOW_CYAN,      // 14
  MAT.GLOW_CYAN_HI,   // 15
  MAT.GLOW_CYAN_LO,   // 16
  MAT.GLOW_AMBER,     // 17
  MAT.GLOW_AMBER_HI,  // 18
  MAT.GLOW_WHITE,     // 19
  MAT.WEAPON_SLOT,    // 20
  MAT.WEAPON_AMBER,   // 21
  MAT.ENGINE_CORE,    // 22
  MAT.CONDUIT_PULSE,  // 23
  MAT.CORE_PLASMA,    // 24
  MAT.GLASS_CYAN,     // 25
  MAT.GLASS_AMBER,    // 26
  MAT.GLASS_DARK,     // 27
  MAT.ROCK_LIGHT,     // 28
  MAT.ROCK_MID,       // 29
  MAT.ROCK_DARK,      // 30
  MAT.ROCK_ORE,       // 31
  MAT.ROCK_FRACTURE,  // 32
];

export const MAT_ID = {
  ARMOR_MAIN: 1,
  ARMOR_LIGHT: 2,
  ARMOR_MID: 3,
  ARMOR_WARM: 4,
  FRAME_DARK: 5,
  FRAME_DEEP: 6,
  FRAME_RIB: 7,
  FRAME_SLATE: 8,
  TRIM_BRONZE: 9,
  TRIM_DARK_BR: 10,
  TRIM_STEEL: 11,
  ACCENT_TEAL: 12,
  ACCENT_RUST: 13,
  GLOW_CYAN: 14,
  GLOW_CYAN_HI: 15,
  GLOW_CYAN_LO: 16,
  GLOW_AMBER: 17,
  GLOW_AMBER_HI: 18,
  GLOW_WHITE: 19,
  WEAPON_SLOT: 20,
  WEAPON_AMBER: 21,
  ENGINE_CORE: 22,
  CONDUIT_PULSE: 23,
  CORE_PLASMA: 24,
  GLASS_CYAN: 25,
  GLASS_AMBER: 26,
  GLASS_DARK: 27,
  ROCK_LIGHT: 28,
  ROCK_MID: 29,
  ROCK_DARK: 30,
  ROCK_ORE: 31,
  ROCK_FRACTURE: 32,
};
