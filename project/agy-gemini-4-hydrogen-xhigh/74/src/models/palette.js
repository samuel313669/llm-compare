// Unified fleet material palette & shared grid constants
// Every solid, translucent, and emissive voxel object shares VOXEL_SIZE = 1.0

export const VOXEL_SIZE = 1.0;

export const MAT = {
  AIR: 0,
  ARMOR_PRIMARY: 1,  // Cool ceramic titanium-slate - broad soft specular, rich value without blowing out
  ARMOR_ALT: 2,      // Muted steel-slate - mid-tone armor slabs for crisp panel contrast
  ARMOR_LIGHT: 3,    // Bright dorsal ridge / bow crest titanium
  DARK_FRAME: 4,     // Recessed obsidian-charcoal - light-absorbing ribs & trenches
  TRIM_METAL: 5,     // Brushed titanium gunmetal - crisp metallic rim highlights
  DARK_VENT: 6,      // Matte deep carbon - deep apertures & thruster shadow wells
  GLOW_CYAN: 7,      // Primary ion cyan - engine throats, spinal core, guide lanes
  GLOW_BLUE: 8,      // Deep cobalt-cyan - secondary recessed channels & deck strips
  GLOW_AMBER: 9,     // Warm plasma amber - ordnance cores, hangar beacons, loader blocks
  GLOW_WHITE: 10,    // Incandescent plasma core - focal inner emitter cells
  GLASS_HOLO: 11,    // Translucent cyan holographic glass voxel
  ROCK_OUTER: 12,    // Asteroid dark basalt
  ROCK_INNER: 13,    // Asteroid fractured mineral slate
  ROCK_VEIN: 14,     // Deep fissure charcoal
  ROCK_EMBER: 15,    // Dynamic fracture seam (dark pre-hit -> incandescent crack on impact)
};

// RGB = base albedo, A = specular strength
export const PALETTE_ALBEDO = new Float32Array([
  0.00, 0.00, 0.00, 0.00, // 0 AIR
  0.46, 0.52, 0.61, 0.38, // 1 ARMOR_PRIMARY (rich titanium slate)
  0.29, 0.35, 0.44, 0.32, // 2 ARMOR_ALT (steel blue-slate)
  0.60, 0.66, 0.75, 0.44, // 3 ARMOR_LIGHT (crisp crest titanium)
  0.06, 0.08, 0.12, 0.10, // 4 DARK_FRAME (light-absorbing obsidian)
  0.20, 0.25, 0.33, 0.85, // 5 TRIM_METAL (sharp metallic glint)
  0.03, 0.04, 0.07, 0.06, // 6 DARK_VENT
  0.24, 0.90, 1.00, 0.25, // 7 GLOW_CYAN
  0.10, 0.46, 0.96, 0.25, // 8 GLOW_BLUE
  0.96, 0.56, 0.18, 0.25, // 9 GLOW_AMBER
  0.90, 0.97, 1.00, 0.25, // 10 GLOW_WHITE
  0.28, 0.86, 1.00, 0.85, // 11 GLASS_HOLO
  0.21, 0.23, 0.28, 0.14, // 12 ROCK_OUTER
  0.35, 0.38, 0.44, 0.18, // 13 ROCK_INNER
  0.10, 0.12, 0.16, 0.08, // 14 ROCK_VEIN
  0.12, 0.13, 0.17, 0.10, // 15 ROCK_EMBER
]);

// RGB = HDR emissive intensity, A = roughness (0.18 sharp -> 0.92 matte)
export const PALETTE_MAT_PROP = new Float32Array([
  0.00, 0.00, 0.00, 0.90, // 0 AIR
  0.00, 0.00, 0.00, 0.54, // 1 ARMOR_PRIMARY
  0.00, 0.00, 0.00, 0.60, // 2 ARMOR_ALT
  0.00, 0.00, 0.00, 0.48, // 3 ARMOR_LIGHT
  0.00, 0.00, 0.00, 0.86, // 4 DARK_FRAME
  0.00, 0.00, 0.00, 0.20, // 5 TRIM_METAL
  0.00, 0.00, 0.00, 0.92, // 6 DARK_VENT
  0.48, 1.65, 1.95, 0.35, // 7 GLOW_CYAN
  0.18, 0.85, 1.65, 0.35, // 8 GLOW_BLUE
  1.75, 0.82, 0.20, 0.35, // 9 GLOW_AMBER
  1.85, 2.15, 2.40, 0.25, // 10 GLOW_WHITE
  0.22, 0.72, 0.95, 0.14, // 11 GLASS_HOLO
  0.00, 0.00, 0.00, 0.84, // 12 ROCK_OUTER
  0.00, 0.00, 0.00, 0.76, // 13 ROCK_INNER
  0.00, 0.00, 0.00, 0.92, // 14 ROCK_VEIN
  0.00, 0.00, 0.00, 0.82, // 15 ROCK_EMBER
]);
