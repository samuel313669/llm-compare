/**
 * Shared configuration, physical geometry dimensions, vinyl editions,
 * and built-in Lo-Fi jazz track definitions for the 3D Interactive Vinyl Record Player.
 */

export const DIMENSIONS = {
  // Tabletop sits at y = 0
  tableY: 0,
  footHeight: 0.24,
  plinth: {
    width: 4.8,
    depth: 3.7,
    height: 0.62,
    bottomY: 0.22,
    topY: 0.84,
    bevelRadius: 0.08,
  },
  deckPlateY: 0.848,
  platter: {
    centerX: -0.56,
    centerZ: -0.02,
    radius: 1.48,
    height: 0.19,
    bottomY: 0.87,
    topY: 1.06,
    matRadius: 1.42,
    matHeight: 0.028,
    matTopY: 1.088,
  },
  vinyl: {
    radius: 1.44,
    thickness: 0.024,
    bottomY: 1.088,
    topY: 1.112,
    labelRadius: 0.48,
    outerGrooveRadius: 1.38,
    innerGrooveRadius: 0.58,
    spindleRadius: 0.036,
    spindleTopY: 1.26,
  },
  tonearm: {
    pivotX: 1.50,
    pivotZ: -0.96,
    pivotY: 1.24,
    effectiveLength: 2.39,
    restYaw: -0.02,
    restPitch: -0.015,
    liftPitch: 0.135,
    playPitch: -0.024,
    armrestX: 1.47,
    armrestZ: 0.52,
  },
  controls: {
    strobeLamp: { x: -1.92, z: 0.88 },
    powerSwitch: { x: -1.98, z: 1.44 },
    rpmSwitch: { x: -1.36, z: 1.50 },
    volumeKnob: { x: 1.96, z: 1.32, radius: 0.21, height: 0.19 },
    brandPlate: { x: 0.58, z: 1.58 },
  },
};

export const RPM_MODES = {
  33: {
    id: 33,
    label: '33⅓ RPM',
    rpm: 33 + 1 / 3,
    radPerSec: ((33 + 1 / 3) * Math.PI * 2) / 60,
    rateMultiplier: 1.0,
  },
  45: {
    id: 45,
    label: '45 RPM',
    rpm: 45,
    radPerSec: (45 * Math.PI * 2) / 60,
    rateMultiplier: 45 / (33 + 1 / 3), // 1.35x speed & pitch
  },
};

export const VINYL_EDITIONS = [
  {
    id: 'classic-black',
    name: '经典黑胶',
    englishName: 'Classic Obsidian',
    subtitle: '180g Audiophile Pressing',
    swatch: '#151518',
    swatchAccent: '#c94c38',
    vinylColor: 0x0d0d10,
    sheenColor: 0x3b332b,
    roughness: 0.24,
    metalness: 0.08,
    clearcoat: 0.82,
    clearcoatRoughness: 0.16,
    anisotropy: 0.92,
    transmission: 0.0,
    opacity: 1.0,
    transparent: false,
    ior: 1.54,
    thickness: 0.08,
    labelTheme: {
      bg: '#f2e3c6',
      primary: '#b93b2a',
      secondary: '#1c1816',
      accent: '#d89b42',
      catalog: 'AUR-001 · STEREO',
      side: 'SIDE A',
      albumTitle: 'MIDNIGHT WALNUT',
      artist: 'AURELIA QUARTET',
      bpmText: '33⅓ RPM · HI-FI',
    },
  },
  {
    id: 'translucent-amber',
    name: '琥珀透明彩胶',
    englishName: 'Translucent Amber',
    subtitle: 'Limited Honey Wax Edition',
    swatch: '#c46b1d',
    swatchAccent: '#f2b857',
    vinylColor: 0xb85a12,
    sheenColor: 0xffb347,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    anisotropy: 0.88,
    transmission: 0.0,
    attenuationColor: 0x9c3e08,
    attenuationDistance: 0.18,
    opacity: 0.74,
    transparent: true,
    ior: 1.52,
    thickness: 0.12,
    labelTheme: {
      bg: '#231712',
      primary: '#e5a446',
      secondary: '#f5e6cc',
      accent: '#9c4e24',
      catalog: 'AUR-002 · AMBER WAX',
      side: 'SIDE A',
      albumTitle: 'AMBER RAIN IN KYOTO',
      artist: 'KAMO RIVER LO-FI',
      bpmText: '33⅓ RPM · ANALOG',
    },
  },
  {
    id: 'cream-ivory',
    name: '奶油白胶',
    englishName: 'Cream Ivory',
    subtitle: 'Warm Milk Pressing',
    swatch: '#ece1cc',
    swatchAccent: '#5f7a61',
    vinylColor: 0xeae0cb,
    sheenColor: 0xfff6e5,
    roughness: 0.28,
    metalness: 0.03,
    clearcoat: 0.72,
    clearcoatRoughness: 0.19,
    anisotropy: 0.82,
    transmission: 0.0,
    opacity: 1.0,
    transparent: false,
    ior: 1.5,
    thickness: 0.08,
    labelTheme: {
      bg: '#4e6752',
      primary: '#f4e9d6',
      secondary: '#d9784a',
      accent: '#e8c48b',
      catalog: 'AUR-003 · CREAM LP',
      side: 'SIDE A',
      albumTitle: 'SUNDAY CREAM LATTE',
      artist: 'VELVET MORNINGS',
      bpmText: '33⅓ RPM · WARM MIX',
    },
  },
];

export const BUILTIN_TRACKS = [
  {
    id: 'midnight-walnut',
    title: 'Midnight Walnut',
    subtitle: 'Lo-Fi Rhodes Jazz · 74 BPM',
    artist: 'Aurelia Quartet',
    duration: 96,
    bpm: 74,
    defaultEdition: 'classic-black',
  },
  {
    id: 'amber-rain',
    title: 'Amber Rain in Kyoto',
    subtitle: 'Bossa Cafe Lo-Fi · 80 BPM',
    artist: 'Kamo River Lo-Fi',
    duration: 96,
    bpm: 80,
    defaultEdition: 'translucent-amber',
  },
  {
    id: 'sunday-cream',
    title: 'Sunday Cream Latte',
    subtitle: 'Cozy Neo-Soul Chill · 68 BPM',
    artist: 'Velvet Mornings',
    duration: 102,
    bpm: 68,
    defaultEdition: 'cream-ivory',
  },
];

export const CAMERA_PRESETS = {
  hero: {
    name: '经典视角',
    position: [1.05, 4.05, 6.95],
    target: [0.85, 0.72, 0.08],
  },
  top: {
    name: '俯视唱片',
    position: [0.25, 6.05, 1.55],
    target: [0.35, 0.92, 0.04],
  },
  closeup: {
    name: '唱臂微距',
    position: [2.25, 2.25, 2.45],
    target: [0.55, 1.05, 0.18],
  },
};

/**
 * Exact Law-of-Cosines solver mapping a target vinyl groove radius r
 * to the corresponding tonearm pivot Y-rotation angle (radians).
 */
export function solveTonearmYawForRadius(targetRadius) {
  const { platter, tonearm } = DIMENSIONS;
  const dx = platter.centerX - tonearm.pivotX;
  const dz = platter.centerZ - tonearm.pivotZ;
  const Lps = Math.hypot(dx, dz);
  const Leff = tonearm.effectiveLength;
  const cosAlpha = Math.max(
    -1,
    Math.min(1, (Lps * Lps + Leff * Leff - targetRadius * targetRadius) / (2 * Lps * Leff))
  );
  const alpha = Math.acos(cosAlpha);
  const baseAngle = Math.atan2(dx, dz);
  return baseAngle + alpha;
}

export function getTonearmYawForProgress(progress) {
  const clamped = Math.max(0, Math.min(1, progress));
  const { outerGrooveRadius, innerGrooveRadius } = DIMENSIONS.vinyl;
  const radius = outerGrooveRadius - clamped * (outerGrooveRadius - innerGrooveRadius);
  return solveTonearmYawForRadius(radius);
}
