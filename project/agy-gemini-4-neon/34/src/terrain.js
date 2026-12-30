export const WATER_LEVEL = 0.0;

/**
 * Deterministic smooth value noise helper for natural park terrain & mountains.
 */
function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x, z, octaves = 4) {
  let value = 0.0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise2D(x * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return value;
}

export function clamp01(t) {
  return Math.max(0.0, Math.min(1.0, t));
}

export function smoothstepRange(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3.0 - 2.0 * t);
}

export function smoothstep01(t) {
  const x = clamp01(t);
  return x * x * (3.0 - 2.0 * x);
}

export function smootherstep01(t) {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
}

/**
 * Shared ground heightfield used by Stage 1 track support columns
 * AND Stage 3 terrain mesh, trees, station plaza, and Ferris wheel.
 *
 * Layout:
 * - Western & Southern amusement park peninsula: lush ground at y = 1.4m .. 4.2m
 * - Central-East & Northern scenic bay: shimmering sunset lake at y < 0 (water surface at y = 0)
 * - Outer distant ring (r > 320m): lake fades into distant sunset mountain foothills
 */
export function getGroundHeight(x, z) {
  // Primary park island centered slightly West-South under station, lift, airtime hills & Ferris wheel
  const dStation = Math.hypot((x + 145) / 115, (z - 25) / 145);
  const dSouth = Math.hypot((x + 15) / 170, (z - 148) / 68);
  const dFerris = Math.hypot((x + 42) / 68, (z - 18) / 65);
  const islandField = Math.min(dStation, dSouth, dFerris);

  // Carve out a gorgeous reflective sunset lake bay under the 70° drop pullout, banked turn & loop edge
  const dLakeCenter = Math.hypot((x - 75) / 118, (z + 45) / 108);
  const lakeCarve = 1.0 - smoothstepRange(0.65, 1.25, dLakeCenter);

  // Smooth island elevation
  const landMask = 1.0 - smoothstepRange(0.72, 1.18, islandField);
  const rolling = (fbm2D(x * 0.011 + 4.2, z * 0.011 - 2.7, 3) - 0.45) * 3.2;

  // Base terrain height: land ~ 2.4m, lakebed ~ -3.2m
  let h = -3.2 + (5.6 + rolling) * landMask;
  h -= lakeCarve * 3.4;

  // Keep station & loading plaza comfortably flat at y = 2.0m
  const dPlaza = Math.hypot((x + 152) / 30, (z - 58) / 42);
  const plazaBlend = 1.0 - smoothstepRange(0.6, 1.25, dPlaza);
  h = h * (1.0 - plazaBlend) + 2.0 * plazaBlend;

  // Keep Ferris wheel plaza flat at y = 2.2m around (-36, 12)
  const dWheel = Math.hypot((x + 36) / 34, (z - 12) / 34);
  const wheelBlend = 1.0 - smoothstepRange(0.55, 1.2, dWheel);
  h = h * (1.0 - wheelBlend) + 2.2 * wheelBlend;

  // Never rise above 4.4m inside the coaster footprint so the lowest track (y=6.5m) always has clear headroom
  const rPark = Math.hypot(x, z);
  if (rPark < 270) {
    h = Math.min(h, 4.3);
  }
  return h;
}

/**
 * Returns the Y height where a coaster support column footing should terminate:
 * on land -> terrain height; in lake -> concrete pier slightly below water surface.
 */
export function getSupportBaseHeight(x, z) {
  const ground = getGroundHeight(x, z);
  return ground < WATER_LEVEL ? WATER_LEVEL - 2.6 : ground - 0.35;
}
