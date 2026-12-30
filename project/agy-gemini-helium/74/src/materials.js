/**
 * Fleet-wide shared material palette — 「折翼阵列 / 苍穹棱镜」(Aether Prism).
 * Calibrated for deep velvety sci-fi cinema contrast under ACES filmic tone mapping:
 *   - Primary hull: cool satin porcelain-slate (holds crisp light-vs-shadow sculpting without whiteout)
 *   - Structural core: deep obsidian basalt & gunmetal trenches absorbing light
 *   - Trim accents: rich dark antique bronze/copper (warm metallic glint, never sandy pastel!)
 *   - Emissive veins: saturated glacier cyan & molten amber-gold driving selective bloom halos
 *   - Asteroids: rugged organic slate-charcoal-umber stone with charred volcanic fracture faces
 */

export const MAT = {
  AIR: 0,
  HULL_LIGHT: 1,       // Main quiet satin ceramic-slate armor
  HULL_MID: 2,         // Secondary cool titanium-slate plate
  HULL_DARK: 3,        // Deep graphite-blue armor recess
  HULL_ACCENT: 4,      // Muted cerulean-steel tactical band
  FRAME_BASALT: 5,     // Deep obsidian-basalt internal rib & trench core
  FRAME_STEEL: 6,      // Dark gunmetal heavy support truss / deck plating
  TRIM_BRONZE: 7,      // Rich dark antique bronze-copper metallic edge trim
  TRIM_GOLD: 8,        // Warm anodized brushed brass collar / pivot ring
  THRUSTER_NOZZLE: 9,  // Scorched dark tungsten nozzle bell interior
  EMIT_CYAN: 10,       // Main energy conduit / beam rail / thruster core
  EMIT_CYAN_BRIGHT: 11,// Hot cerulean-white inner core / reactor heart
  EMIT_AMBER: 12,      // Hangar guide strips, warning pips, bridge accent
  EMIT_AMBER_HOT: 13,  // Missile warhead tip / molten impact / reactor pulse
  DECK_FLOOR: 14,      // Deep brushed slate interior floor plating
  DECK_LIGHT: 15,      // Mid slate-titanium interior walkway / dais stone
  GLASS_TINT: 16,      // Translucent smoked viewport / energy chamber glass
  EMIT_GLASS_CYAN: 17, // Translucent glowing cyan voxel (holo / energy slugs)
  EMIT_GLASS_AMBER: 18,// Translucent glowing amber voxel (reactor lattice)
  ROCK_DARK: 19,       // Asteroid deep volcanic basalt shadow rock
  ROCK_MID: 20,        // Asteroid cool grey-umber fractured stone
  ROCK_LIGHT: 21,      // Asteroid weathered dusty-grey ridge stone
  ROCK_ORE: 22,        // Asteroid subtle oxidized iron mineral vein
  ROCK_CHAR: 23,       // Exposed charred volcanic interior fracture face
  EMIT_WHITE: 24,      // Crisp cool-white strip / bridge overhead light
  HULL_PANEL_ALT: 25,  // Subtle cool-pewter offset hull plate for panel relief
  ARM_MECH: 26,        // Abstract industrial dark-ochre crane/clamp
  MISSILE_BODY: 27,    // Crisp pale-steel missile casing
};

export const MATERIAL_COUNT = 28;

export function buildMaterialTables() {
  const base = new Float32Array(MATERIAL_COUNT * 4);
  const props = new Float32Array(MATERIAL_COUNT * 4);

  const set = (id, r, g, b, rough, metal, emit, alpha = 1.0, noise = 0.04) => {
    const i = id * 4;
    base[i] = r; base[i + 1] = g; base[i + 2] = b; base[i + 3] = rough;
    props[i] = metal; props[i + 1] = emit; props[i + 2] = alpha; props[i + 3] = noise;
  };

  set(MAT.AIR,              0.00, 0.00, 0.00, 1.00, 0.00, 0.00, 0.00, 0.00);
  // Primary ceramic-slate armor (sculpted rich tonal range!)
  set(MAT.HULL_LIGHT,       0.52, 0.56, 0.63, 0.44, 0.22, 0.00, 1.00, 0.04);
  set(MAT.HULL_MID,         0.33, 0.38, 0.45, 0.48, 0.28, 0.00, 1.00, 0.045);
  set(MAT.HULL_DARK,        0.16, 0.20, 0.26, 0.54, 0.38, 0.00, 1.00, 0.04);
  set(MAT.HULL_ACCENT,      0.17, 0.30, 0.44, 0.40, 0.35, 0.00, 1.00, 0.035);
  set(MAT.HULL_PANEL_ALT,   0.43, 0.47, 0.53, 0.46, 0.24, 0.00, 1.00, 0.04);
  // Deep secondary structure (absorbs light dramatically)
  set(MAT.FRAME_BASALT,     0.06, 0.075,0.105,0.78, 0.36, 0.00, 1.00, 0.045);
  set(MAT.FRAME_STEEL,      0.11, 0.14, 0.19, 0.52, 0.64, 0.00, 1.00, 0.04);
  // Rich antique bronze-copper metallic edge accents (never washed-out beige!)
  set(MAT.TRIM_BRONZE,      0.48, 0.32, 0.15, 0.26, 0.88, 0.00, 1.00, 0.035);
  set(MAT.TRIM_GOLD,        0.68, 0.47, 0.21, 0.22, 0.94, 0.00, 1.00, 0.025);
  set(MAT.THRUSTER_NOZZLE,  0.075,0.09, 0.125,0.48, 0.78, 0.00, 1.00, 0.05);
  // Saturated HDR emissive accents (drive crisp selective colored halos)
  set(MAT.EMIT_CYAN,        0.08, 0.72, 1.00, 0.20, 0.00, 2.30, 1.00, 0.02);
  set(MAT.EMIT_CYAN_BRIGHT, 0.42, 0.92, 1.00, 0.15, 0.00, 3.60, 1.00, 0.02);
  set(MAT.EMIT_AMBER,       1.00, 0.54, 0.12, 0.20, 0.00, 2.15, 1.00, 0.02);
  set(MAT.EMIT_AMBER_HOT,   1.00, 0.40, 0.08, 0.15, 0.00, 3.30, 1.00, 0.02);
  set(MAT.EMIT_WHITE,       0.78, 0.88, 1.00, 0.18, 0.00, 2.20, 1.00, 0.01);
  // Deep brushed interior decks
  set(MAT.DECK_FLOOR,       0.085,0.105,0.145,0.36, 0.52, 0.00, 1.00, 0.04);
  set(MAT.DECK_LIGHT,       0.26, 0.30, 0.37, 0.36, 0.34, 0.00, 1.00, 0.035);
  // Translucent voxel solids
  set(MAT.GLASS_TINT,       0.14, 0.26, 0.38, 0.14, 0.38, 0.14, 0.38, 0.01);
  set(MAT.EMIT_GLASS_CYAN,  0.10, 0.76, 1.00, 0.15, 0.00, 1.65, 0.54, 0.02);
  set(MAT.EMIT_GLASS_AMBER, 1.00, 0.52, 0.12, 0.15, 0.00, 1.65, 0.54, 0.02);
  // Organic natural asteroid geology (reduced zebra contrast!)
  set(MAT.ROCK_DARK,        0.13, 0.125,0.13, 0.94, 0.04, 0.00, 1.00, 0.07);
  set(MAT.ROCK_MID,         0.20, 0.185,0.18, 0.92, 0.05, 0.00, 1.00, 0.07);
  set(MAT.ROCK_LIGHT,       0.28, 0.255,0.24, 0.88, 0.06, 0.00, 1.00, 0.065);
  set(MAT.ROCK_ORE,         0.34, 0.23, 0.15, 0.68, 0.44, 0.00, 1.00, 0.06);
  set(MAT.ROCK_CHAR,        0.075,0.068,0.07, 0.96, 0.08, 0.02, 1.00, 0.06);
  // Industrial abstract machinery & ordnance
  set(MAT.ARM_MECH,         0.32, 0.24, 0.15, 0.44, 0.68, 0.00, 1.00, 0.04);
  set(MAT.MISSILE_BODY,     0.64, 0.68, 0.74, 0.30, 0.46, 0.00, 1.00, 0.02);

  return { base, props };
}

export function isTranslucentMat(mat) {
  return mat === MAT.GLASS_TINT || mat === MAT.EMIT_GLASS_CYAN || mat === MAT.EMIT_GLASS_AMBER;
}
