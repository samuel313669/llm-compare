import * as THREE from 'three';
import { BRIDGE_CONFIG, LIGHTING_PRESETS } from '../config.js';

// =============================================================================
// Deterministic Procedural Math & Noise Helpers (All prefixed with `_env_`)
// =============================================================================

function _env_clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function _env_smoothstep(edge0, edge1, x) {
  const t = _env_clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function _env_lerp(a, b, t) {
  return a + (b - a) * t;
}

function _env_hash2(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function _env_noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = _env_hash2(ix, iy);
  const b = _env_hash2(ix + 1, iy);
  const c = _env_hash2(ix, iy + 1);
  const d = _env_hash2(ix + 1, iy + 1);

  return _env_lerp(_env_lerp(a, b, ux), _env_lerp(c, d, ux), uy);
}

function _env_fbm2(x, y, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * _env_noise2(x * freq, y * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

function _env_ridged2(x, y, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = _env_noise2(x * freq, y * freq);
    const ridge = 1.0 - Math.abs(n * 2.0 - 1.0);
    value += amp * ridge * ridge;
    norm += amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return value / norm;
}

function _env_gauss2(x, z, cx, cz, rx, rz, amp) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return amp * Math.exp(-(dx * dx + dz * dz));
}

function _env_setColor(target, value) {
  if (value === undefined || value === null) return;
  if (value.isColor) {
    target.copy(value);
  } else {
    target.set(value);
  }
}

function _env_setDirection(target, value) {
  if (!value) return;
  if (value.isVector3) {
    target.copy(value);
  } else if (Array.isArray(value) && value.length >= 3) {
    target.set(value[0], value[1], value[2]);
  }
  if (target.lengthSq() > 1e-8) {
    target.normalize();
  }
}

// =============================================================================
// Procedural Atmospheric Sky Dome Shaders (GLSL)
// =============================================================================

const _env_SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vWorldDir = normalize(position);
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // Prevent far-plane clipping if camera zooms far out while staying strictly behind terrain
    clipPos.z = min(clipPos.z, clipPos.w * 0.99998);
    gl_Position = clipPos;
  }
`;

const _env_SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyGlow;
  uniform vec3 uSunDir;
  uniform vec3 uSunDiscColor;
  uniform float uStarIntensity;
  uniform float uTime;

  varying vec3 vWorldDir;

  float envHash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float envHash31(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 envHash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  float envNoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = envHash21(i);
    float b = envHash21(i + vec2(1.0, 0.0));
    float c = envHash21(i + vec2(0.0, 1.0));
    float d = envHash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float envFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * envNoise2(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  // Isotropic spherical-cell starfield layer (zero zenith pinching, zero cell-edge clipping)
  vec3 envStarLayer(vec3 dir, float scale, float threshold, float time) {
    vec3 gv = dir * scale;
    vec3 id = floor(gv);
    float rnd = envHash31(id);
    if (rnd < threshold) {
      return vec3(0.0);
    }

    vec3 jitter = (envHash33(id) - 0.5) * 0.54;
    vec3 starDir = normalize(id + 0.5 + jitter);
    float angDist = length(dir - starDir) * scale;

    float coreRadius = mix(0.055, 0.135, fract(rnd * 43.17));
    float core = smoothstep(coreRadius, 0.0, angDist);
    core = pow(core, 2.3);
    float halo = exp(-angDist * 11.5) * smoothstep(0.21, 0.0, angDist) * 0.24 * fract(rnd * 17.3);

    float twinkleFreq = 1.6 + fract(rnd * 71.9) * 3.8;
    float twinkle = 0.66 + 0.34 * sin(time * twinkleFreq + rnd * 62.8318);
    float mag = mix(0.45, 1.45, pow(fract(rnd * 29.3), 1.6));

    // Subtle spectral star tints: cool blue-white, warm gold-white, pure white
    float tint = fract(rnd * 97.1);
    vec3 starCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.90, 0.74), tint);
    return starCol * (core + halo) * twinkle * mag;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunDir = normalize(uSunDir);
    float elev = dir.y;
    float clampedElev = max(elev, 0.0);

    // 1. Rich multi-stop vertical atmospheric sky gradient
    float tLow = smoothstep(0.0, 0.26, pow(clampedElev, 0.78));
    float tHigh = smoothstep(0.14, 0.82, pow(clampedElev, 0.66));
    vec3 sky = mix(uSkyHorizon, uSkyMid, tLow);
    sky = mix(sky, uSkyZenith, tHigh);

    // Smooth atmospheric horizon haze band
    float horizonBand = exp(-abs(elev) * 13.5);
    sky = mix(sky, mix(uSkyHorizon, uSkyGlow, 0.32), horizonBand * 0.48);

    // Azimuthal solar glow concentrated along the sunset/sunrise horizon
    float horizLen = length(dir.xz);
    vec2 dirXZ = horizLen > 1e-4 ? (dir.xz / horizLen) : vec2(1.0, 0.0);
    float sunHorizLen = length(sunDir.xz);
    vec2 sunXZ = sunHorizLen > 1e-4 ? (sunDir.xz / sunHorizLen) : vec2(1.0, 0.0);
    float sunAzimuth = max(dot(dirXZ, sunXZ), 0.0) * smoothstep(0.0, 0.08, horizLen);
    float horizonGlow = exp(-clampedElev * 5.2) * pow(sunAzimuth, 2.4);
    sky += uSkyGlow * horizonGlow * 0.38 * smoothstep(-0.08, 0.03, elev);

    // Sub-horizon sea-mist reflection fade
    if (elev < 0.0) {
      vec3 belowCol = mix(uSkyHorizon * 0.55, uSkyZenith * 0.28, smoothstep(0.0, -0.35, elev));
      sky = mix(sky, belowCol, smoothstep(0.0, -0.14, elev));
    }

    // 2. Wide Mie scattering halo + crisp solar / lunar disc
    float sunCos = max(dot(dir, sunDir), 0.0);
    float aboveHoriz = smoothstep(-0.07, 0.03, elev);
    float nightHaloScale = mix(1.0, 0.20, smoothstep(0.25, 0.85, uStarIntensity));
    float mieWide = (pow(sunCos, 6.0) * 0.22 + pow(sunCos, 28.0) * 0.38) * nightHaloScale;
    float mieTight = pow(sunCos, mix(180.0, 420.0, uStarIntensity)) * mix(0.72, 0.24, uStarIntensity);
    sky += uSkyGlow * mieWide * aboveHoriz;
    sky += uSunDiscColor * mieTight * aboveHoriz;

    float discMask = smoothstep(0.99918, 0.99962, sunCos) * smoothstep(-0.025, 0.015, elev);
    // Subtle lunar mare texture when night starfield is strong
    float mare = 1.0 - 0.16 * smoothstep(0.35, 0.75, envFbm(dir.xy * 55.0 + dir.z * 32.0)) * uStarIntensity;
    float discBoost = mix(2.15, 1.05, uStarIntensity);
    sky = mix(sky, uSunDiscColor * discBoost * mare, discMask);

    // 3. Soft drifting high-altitude wispy cirrus / stratus clouds
    if (elev > 0.015) {
      vec2 cloudUV = dir.xz / (elev + 0.155);
      vec2 drift = vec2(uTime * 0.0085, uTime * 0.0022);
      vec2 p = cloudUV * vec2(0.46, 0.76) - drift;

      float warp = envFbm(p * 0.65 + vec2(3.1, 7.4));
      float n1 = envFbm(p + vec2(warp * 0.85, -warp * 0.45));
      float n2 = envFbm(p * 2.15 - drift * 1.4 + vec2(11.3, 4.2));
      float wisps = smoothstep(0.47, 0.80, n1 * 0.72 + n2 * 0.28);

      // Smooth horizon & high-zenith fade so clouds curl cleanly across the dome
      float cloudMask = wisps * smoothstep(0.018, 0.19, elev) * (0.48 + 0.52 * smoothstep(0.92, 0.25, elev));
      float sunForward = pow(sunCos, 3.0);
      vec3 cloudShadow = mix(uSkyMid * 0.92, uSkyHorizon * 0.88, 0.42);
      vec3 cloudLit = mix(uSkyHorizon * 1.08, uSkyGlow * 1.28, 0.52 + 0.48 * sunForward);
      vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.28, 0.82, n2 + sunForward * 0.35));

      float nightAtten = mix(0.54, 0.18, uStarIntensity);
      sky = mix(sky, cloudCol, clamp(cloudMask * nightAtten, 0.0, 0.68));
    }

    // 4. Multi-scale twinkling starfield + subtle Milky Way band
    if (uStarIntensity > 0.001 && elev > 0.02) {
      // Keep sunset twilight stars gracefully high in the zenith while starry night fills the sky
      float minStarElev = mix(0.22, 0.025, smoothstep(0.18, 0.65, uStarIntensity));
      float starHorizonFade = smoothstep(minStarElev, minStarElev + 0.24, elev);
      float moonGlareMask = 1.0 - smoothstep(0.985, 0.999, sunCos);

      vec3 stars = vec3(0.0);
      stars += envStarLayer(dir, 115.0, 0.895, uTime);
      stars += envStarLayer(dir, 215.0, 0.865, uTime) * 0.72;
      stars += envStarLayer(dir, 340.0, 0.855, uTime) * 0.42;

      // Subtle diagonal Milky Way celestial dust band across deep night sky
      float mwPlane = abs(dot(dir, normalize(vec3(0.52, 0.48, -0.70))));
      float mwBand = exp(-mwPlane * mwPlane * 16.0);
      float mwDust = envFbm(dir.xz * 4.5 + dir.xy * 3.2);
      vec3 milkyWay = vec3(0.11, 0.15, 0.26) * mwBand * smoothstep(0.32, 0.82, mwDust) * 0.45 * uStarIntensity;

      sky += (stars * 1.35 + milkyWay) * uStarIntensity * starHorizonFade * moonGlareMask;
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

// =============================================================================
// Terrain Elevation & Bridge Corridor Clearance Math
// =============================================================================

/**
 * Exact longitudinal elevation profile directly underneath the North & South bridge
 * approach corridors (|x| <= 22, |z| ∈ [475, 760]):
 *   - Open water up to Pylon (|z| = 492)
 *   - Gentle bluff rise beneath Anchorage (|z| = 536) and approach viaduct piers (514..652)
 *   - Strictly below y = 23 for |z| < 655 and strictly below y = 32.5 across the entire roadway
 *   - Seamlessly joins the approach abutment at |z| = 665..680
 */
function _env_corridorElevation(absZ) {
  const { PYLON_Z, ANCHORAGE_Z, APPROACH_END_Z, DECK_Y, WATER_Y } = BRIDGE_CONFIG;
  const pylonClearZ = PYLON_Z + 4;        // 496: open water cleanly past End Pylon
  const shoreStartZ = PYLON_Z + 20;       // 512: shoreline starts rising beneath approach
  const viaductClearZ = APPROACH_END_Z - 25; // 655: stays safely below girders & deck
  const abutMeetZ = APPROACH_END_Z - 2;   // 678: meets concrete headland abutment cleanly
  const roadMeetY = DECK_Y - 1.4;         // 32.1 (< 32.5, strictly beneath road surface)

  if (absZ <= pylonClearZ) {
    return WATER_Y - 5.5;
  }
  if (absZ <= shoreStartZ) {
    return _env_lerp(WATER_Y - 5.5, WATER_Y + 2.2, _env_smoothstep(pylonClearZ, shoreStartZ, absZ));
  }
  if (absZ <= ANCHORAGE_Z) {
    return _env_lerp(WATER_Y + 2.2, WATER_Y + 7.6, _env_smoothstep(shoreStartZ, ANCHORAGE_Z, absZ));
  }
  if (absZ <= viaductClearZ) {
    const t = (absZ - ANCHORAGE_Z) / (viaductClearZ - ANCHORAGE_Z);
    return WATER_Y + 7.6 + 15.0 * Math.pow(t, 1.14); // 7.6 -> 22.6
  }
  if (absZ <= abutMeetZ) {
    return _env_lerp(WATER_Y + 22.6, roadMeetY, _env_smoothstep(viaductClearZ, abutMeetZ, absZ));
  }
  if (absZ <= APPROACH_END_Z + 60) {
    return _env_lerp(roadMeetY, DECK_Y + 0.9, _env_smoothstep(abutMeetZ, APPROACH_END_Z + 60, absZ));
  }
  return DECK_Y + 0.9;
}

/**
 * North Marin Headlands shoreline contour Z(x) (strictly <= -496).
 */
function _env_northShoreZ(x) {
  let z = -504;
  // Kirby Cove gentle coastal bay indentation west of the bridge
  z -= 64 * Math.exp(-Math.pow((x + 225) / 115, 2));
  // Point Bonita dramatic rocky promontory jutting toward the strait
  z += 38 * Math.exp(-Math.pow((x + 440) / 120, 2));
  // Far West Pacific coastline retreating northwest
  if (x < -560) {
    z -= (-560 - x) * 0.24;
  }
  // East Sausalito / Richardson Bay coastline curving open toward SF Bay
  if (x > 95) {
    z -= Math.pow((x - 95) / 145, 1.24) * 32;
  }
  // Organic rocky coastline irregularity outside the immediate bridge corridor
  const corrCalm = _env_smoothstep(48, 160, Math.abs(x));
  const wobble = (_env_fbm2(x * 0.0028 + 4.1, 1.7, 3) - 0.5) * 78 * corrCalm;
  return Math.min(-496, z + wobble);
}

/**
 * South San Francisco / Presidio shoreline contour Z(x) (strictly >= +496).
 */
function _env_southShoreZ(x) {
  let z = 504;
  // West Baker Beach / Lands End sweeping southwest into the Pacific
  if (x < -120) {
    z += Math.pow((-120 - x) / 160, 1.18) * 30;
  }
  // East Crissy Field / Marina Green bay shoreline (keeps INITIAL_CAMERA [265,96,435] well over water)
  if (x > 80 && x < 920) {
    z += 68 * Math.sin(_env_clamp((x - 80) / 840, 0, 1) * Math.PI);
  }
  // Downtown SF / Embarcadero waterfront peninsula shelf (x ∈ [900, 1600])
  if (x >= 900 && x <= 1620) {
    z += 42;
  }
  // Far East Bay opening past Embarcadero
  if (x > 1620) {
    z += 42 + (x - 1620) * 0.52;
  }
  const corrCalm = _env_smoothstep(48, 165, Math.abs(x));
  const wobble = (_env_fbm2(x * 0.0026 + 11.4, 8.2, 3) - 0.5) * 62 * corrCalm;
  return Math.max(496, z + wobble);
}

/**
 * Samples stylized Marin Headlands (North, z < -475) height at world (x, z).
 */
function _env_sampleNorthHeight(x, z) {
  const absZ = Math.abs(z);
  const shoreZ = _env_northShoreZ(x);
  const inland = shoreZ - z; // > 0 on land, < 0 in water

  let h;
  if (inland <= 0) {
    // Clean submerged sea-floor shelf
    h = -13.0 * _env_smoothstep(0, -52, inland);
  } else {
    // Dramatic steep California coastal rise from sea cliffs up to rolling mountain ridges
    const rise = Math.pow(_env_smoothstep(0, 310, inland), 0.72);
    const broadRoll = _env_fbm2(x * 0.00145 + 2.3, z * 0.00145 - 1.4, 4);
    const ridges = _env_ridged2(x * 0.0019 - 5.1, z * 0.0019 + 3.7, 4);
    const crags = _env_ridged2(x * 0.0046 + 9.2, z * 0.0046 - 4.1, 3);

    // Base coastal highland elevation
    h = rise * (48 + broadRoll * 68 + ridges * 82 + crags * 20);

    // Iconic Marin Headlands landmark mountain masses:
    // 1. Hawk Hill / Slacker Hill towering directly northwest behind the North Tower
    h += _env_gauss2(x, z, -365, -940, 380, 330, 128) * (0.72 + 0.42 * ridges);
    // 2. Western Pacific Headlands / Tennessee Ridge
    h += _env_gauss2(x, z, -1180, -1380, 560, 440, 132) * (0.70 + 0.40 * ridges);
    // 3. Distant Mt. Tamalpais grand ridge silhouette
    h += _env_gauss2(x, z, -420, -1960, 740, 420, 138) * (0.75 + 0.35 * broadRoll);
    // 4. Eastern Sausalito / Wolfback Ridge & Tiburon hills
    h += _env_gauss2(x, z, 410, -1120, 420, 360, 108) * (0.68 + 0.42 * ridges);
    h += _env_gauss2(x, z, 1180, -1480, 540, 420, 96) * (0.70 + 0.38 * broadRoll);

    // Carve picturesque Kirby Cove hollow near the western beach
    h -= _env_gauss2(x, z, -235, -625, 115, 95, 58) * _env_smoothstep(15, 90, inland);

    // Sculpt a crisp coastal cliff perch for the Point Bonita Lighthouse at (-420, -620)
    const lhDist = Math.hypot((x + 420) / 48, (z + 620) / 48);
    if (lhDist < 1.8) {
      const perchBlend = 1.0 - _env_smoothstep(0.42, 1.65, lhDist);
      h = _env_lerp(h, 42.0, perchBlend);
    }

    // Soft far-horizon edge fade so outer boundary settles naturally into mist
    const edgeFade =
      (1.0 - _env_smoothstep(1780, 2180, Math.abs(x))) *
      (1.0 - _env_smoothstep(2080, 2385, absZ));
    h *= 0.16 + 0.84 * edgeFade;
    h = _env_clamp(h, -12, 274);
  }

  // Strictly submerge front water-facing mesh edge (z near -475), with gentle organic eastern bay taper
  const eastShoreSoften = _env_smoothstep(140, 540, x) * 68;
  const frontEdgeMask = _env_smoothstep(-475, -502 - eastShoreSoften, z);
  h = _env_lerp(-11.0, h, frontEdgeMask);

  // CRITICAL BRIDGE CORRIDOR CARVING:
  // Keeps water open up to North Pylon (z = -492), seats North Anchorage & viaduct cleanly,
  // and guarantees zero clipping into DECK_Y (33.5) across |x| <= 22, |z| < 680.
  const absX = Math.abs(x);
  if (absX < 74 && absZ < 810) {
    const corrY = _env_corridorElevation(absZ);
    const latWeight = 1.0 - _env_smoothstep(22.5, 72.0, absX);
    const zWeight = 1.0 - _env_smoothstep(690, 805, absZ);
    const w = latWeight * zWeight;
    h = _env_lerp(h, corrY, w);
  }

  return h;
}

/**
 * Samples stylized San Francisco / Presidio Bluff (South, z > +475) height at world (x, z).
 */
function _env_sampleSouthHeight(x, z) {
  const shoreZ = _env_southShoreZ(x);
  const inland = z - shoreZ; // > 0 on land, < 0 in water

  let h;
  if (inland <= 0) {
    h = -13.0 * _env_smoothstep(0, -52, inland);
  } else {
    const rise = Math.pow(_env_smoothstep(0, 290, inland), 0.78);
    const broadRoll = _env_fbm2(x * 0.00155 + 15.2, z * 0.00155 + 6.4, 4);
    const ridges = _env_ridged2(x * 0.0021 - 8.4, z * 0.0021 + 12.1, 4);

    // Lower, broader Presidio hills than Marin Headlands
    h = rise * (24 + broadRoll * 44 + ridges * 38);

    // 1. Fort Point Overlook / Western Presidio Coastal Bluffs
    h += _env_gauss2(x, z, -380, 860, 340, 280, 62) * (0.72 + 0.35 * ridges);
    // 2. Lands End / Sutro Heights southwest hills
    h += _env_gauss2(x, z, -1120, 1340, 560, 420, 74) * (0.74 + 0.35 * broadRoll);
    // 3. Presidio Main Post / Pacific Heights
    h += _env_gauss2(x, z, 280, 1220, 430, 340, 48) * (0.75 + 0.32 * broadRoll);
    // 4. Distant Twin Peaks silhouette
    h += _env_gauss2(x, z, 110, 1780, 520, 340, 68) * (0.78 + 0.30 * ridges);

    // Keep Crissy Field & Flyover Waypoint #9 zone (x ∈ [35, 360], z ∈ [495, 680]) low & open
    const crissyFlat =
      (1.0 - _env_smoothstep(18, 280, Math.hypot((x - 190) / 1.4, z - 575))) *
      _env_smoothstep(0, 45, inland);
    h = _env_lerp(h, 8.5 + broadRoll * 8.0, crissyFlat * 0.75);

    // Sculpt a graded waterfront urban plateau for the Distant SF Skyline (x ∈ [880, 1600], z ∈ [540, 1180])
    const cityMaskX = _env_smoothstep(820, 930, x) * (1.0 - _env_smoothstep(1540, 1690, x));
    const cityMaskZ = _env_smoothstep(525, 600, z) * (1.0 - _env_smoothstep(1130, 1290, z));
    const cityMask = cityMaskX * cityMaskZ;
    if (cityMask > 0.001) {
      const urbanSlope = 5.5 + _env_smoothstep(560, 1160, z) * 20.0 + broadRoll * 6.0;
      h = _env_lerp(h, urbanSlope, cityMask * 0.88);
    }

    // Soft far-horizon taper
    const edgeFade =
      (1.0 - _env_smoothstep(1580, 1800, -x)) *
      (1.0 - _env_smoothstep(1820, 2090, x)) *
      (1.0 - _env_smoothstep(1820, 2090, z));
    h *= 0.16 + 0.84 * edgeFade;
    h = _env_clamp(h, -12, 144);
  }

  // Submerge front water-facing mesh edge (z near +475)
  const frontEdgeMask = _env_smoothstep(475, 496, z);
  h = _env_lerp(-11.0, h, frontEdgeMask);

  // CRITICAL BRIDGE CORRIDOR CARVING (South Anchorage + Approach Viaduct)
  const absX = Math.abs(x);
  if (absX < 74 && z < 810) {
    const corrY = _env_corridorElevation(z);
    const latWeight = 1.0 - _env_smoothstep(22.5, 72.0, absX);
    const zWeight = 1.0 - _env_smoothstep(690, 805, z);
    const w = latWeight * zWeight;
    h = _env_lerp(h, corrY, w);
  }

  return h;
}

// =============================================================================
// Faceted Stylized Low-Poly Coastal Mountain Mesh Builder
// =============================================================================

function _env_buildTerrainMesh({
  name,
  xs,
  zs,
  sampleHeight,
  isSouth,
  material,
}) {
  const nx = xs.length;
  const nz = zs.length;

  // Build jittered vertex grid (keeping bridge corridor & outer borders exact)
  const gridX = new Float32Array(nx * nz);
  const gridY = new Float32Array(nx * nz);
  const gridZ = new Float32Array(nx * nz);

  for (let iz = 0; iz < nz; iz++) {
    const baseZ = zs[iz];
    const dzLocal =
      iz === 0
        ? Math.abs(zs[1] - zs[0])
        : iz === nz - 1
          ? Math.abs(zs[nz - 1] - zs[nz - 2])
          : Math.min(Math.abs(zs[iz + 1] - zs[iz]), Math.abs(zs[iz] - zs[iz - 1]));

    for (let ix = 0; ix < nx; ix++) {
      const baseX = xs[ix];
      const dxLocal =
        ix === 0
          ? Math.abs(xs[1] - xs[0])
          : ix === nx - 1
            ? Math.abs(xs[nx - 1] - xs[nx - 2])
            : Math.min(Math.abs(xs[ix + 1] - xs[ix]), Math.abs(xs[ix] - xs[ix - 1]));

      // Keep outer boundary & bridge corridor vertices unjittered for surgical clearance
      const onBoundary = ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1;
      const inCorridor = Math.abs(baseX) <= 36 && Math.abs(baseZ) <= 730;
      const nearLighthouse = !isSouth && Math.hypot(baseX + 420, baseZ + 620) < 75;

      let vx = baseX;
      let vz = baseZ;
      if (!onBoundary && !inCorridor && !nearLighthouse) {
        const jx = (_env_hash2(ix * 3.1 + (isSouth ? 51 : 7), iz * 5.7) - 0.5) * 0.44;
        const jz = (_env_hash2(ix * 7.3, iz * 2.9 + (isSouth ? 97 : 19)) - 0.5) * 0.44;
        vx += jx * dxLocal;
        vz += jz * dzLocal;
      }

      const idx = iz * nx + ix;
      gridX[idx] = vx;
      gridZ[idx] = vz;
      gridY[idx] = sampleHeight(vx, vz);
    }
  }

  // Non-indexed faceted triangles so every low-poly facet gets crisp solid-toned coastal colors
  const triCount = (nx - 1) * (nz - 1) * 2;
  const positions = new Float32Array(triCount * 9);
  const colors = new Float32Array(triCount * 9);

  // Coastal California palette colors (linear via THREE.Color)
  const colSubmerged = new THREE.Color(0x1b2f3a);
  const colWetBasalt = new THREE.Color(0x34363a);
  const colCoveSand = new THREE.Color(0xc5a476);
  const colCliffChert = new THREE.Color(0x6e5447);
  const colCliffStone = new THREE.Color(0x5b554e);
  const colDryGrass = new THREE.Color(0xa68954);
  const colWarmOchre = new THREE.Color(0xb8965d);
  const colCoastalSage = new THREE.Color(0x566444);
  const colPresidioPine = new THREE.Color(0x3b503b);
  const colCragPeak = new THREE.Color(0x7c766d);
  const colUrbanShelf = new THREE.Color(0x585c60);
  const tmpCol = new THREE.Color();
  const tmpBlend = new THREE.Color();

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();

  let ptr = 0;

  function pushTriangle(i0, i1, i2, facetSeed) {
    vA.set(gridX[i0], gridY[i0], gridZ[i0]);
    vB.set(gridX[i1], gridY[i1], gridZ[i1]);
    vC.set(gridX[i2], gridY[i2], gridZ[i2]);

    // Ensure upward-facing CCW winding (faceNormal.y >= 0)
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    faceNormal.crossVectors(e1, e2);
    if (faceNormal.y < 0) {
      tmpV.copy(vB);
      vB.copy(vC);
      vC.copy(tmpV);
      faceNormal.negate();
    }
    const len = faceNormal.length();
    if (len > 1e-6) {
      faceNormal.divideScalar(len);
    } else {
      faceNormal.set(0, 1, 0);
    }

    const cx = (vA.x + vB.x + vC.x) / 3;
    const cy = (vA.y + vB.y + vC.y) / 3;
    const cz = (vA.z + vB.z + vC.z) / 3;
    const slope = 1.0 - _env_clamp(faceNormal.y, 0, 1);

    // Biome noise for organic golden-grass vs olive-sage chaparral patches
    const biome = _env_fbm2(cx * 0.0024 + 3.7, cz * 0.0024 - 6.1, 3);
    const cliffTone = _env_hash2(Math.floor(cx * 0.04), Math.floor(cz * 0.04));

    if (cy < -0.4) {
      tmpCol.copy(colSubmerged);
    } else if (cy < 6.8 && slope < 0.24) {
      // Sandy golden cove beaches (Kirby Cove, Crissy Field, Baker Beach)
      tmpCol.copy(colCoveSand).lerp(colWetBasalt, _env_smoothstep(0.14, 0.24, slope) * 0.5);
    } else if (cy < 15.5) {
      // Dark wet coastal basalt sea cliffs
      const rockMix = _env_smoothstep(1.5, 15.5, cy);
      tmpCol.copy(colWetBasalt).lerp(colCliffStone, rockMix * 0.72);
    } else {
      // Mid-to-upper hillside strata: warm ochre dry grass & coastal sage olive ridges
      tmpCol.copy(colDryGrass).lerp(colWarmOchre, _env_smoothstep(0.35, 0.78, biome));
      const sageWeight = _env_smoothstep(0.30, 0.72, 1.0 - biome);
      tmpBlend.copy(isSouth ? colPresidioPine : colCoastalSage);
      tmpCol.lerp(tmpBlend, sageWeight * (isSouth ? 0.76 : 0.62));

      // Steep exposed Franciscan chert / sandstone cliff faces
      if (slope > 0.28) {
        const cliffFactor = _env_smoothstep(0.28, 0.56, slope);
        tmpBlend.copy(colCliffChert).lerp(colCliffStone, cliffTone);
        tmpCol.lerp(tmpBlend, cliffFactor * 0.85);
      }

      // Upper rocky windswept mountain crag peaks
      if (cy > 155) {
        const peakFactor = _env_smoothstep(155, 248, cy);
        tmpCol.lerp(colCragPeak, peakFactor * 0.65);
      }
    }

    // Subtle urban slate-olive tint beneath the distant SF downtown skyline plateau
    if (isSouth && cx > 860 && cx < 1620 && cz > 530 && cz < 1200 && cy > 1.0) {
      const cityT =
        _env_smoothstep(860, 960, cx) *
        (1.0 - _env_smoothstep(1520, 1620, cx)) *
        _env_smoothstep(530, 620, cz) *
        (1.0 - _env_smoothstep(1100, 1200, cz));
      tmpCol.lerp(colUrbanShelf, cityT * 0.62);
    }

    // Crisp low-poly per-facet tonal micro-variation (±6%)
    const jitter = 0.94 + _env_hash2(facetSeed, Math.floor(cx + cz) * 0.13) * 0.12;
    const r = _env_clamp(tmpCol.r * jitter, 0, 1);
    const g = _env_clamp(tmpCol.g * jitter, 0, 1);
    const b = _env_clamp(tmpCol.b * jitter, 0, 1);

    positions[ptr] = vA.x;
    positions[ptr + 1] = vA.y;
    positions[ptr + 2] = vA.z;
    positions[ptr + 3] = vB.x;
    positions[ptr + 4] = vB.y;
    positions[ptr + 5] = vB.z;
    positions[ptr + 6] = vC.x;
    positions[ptr + 7] = vC.y;
    positions[ptr + 8] = vC.z;

    colors[ptr] = r;
    colors[ptr + 1] = g;
    colors[ptr + 2] = b;
    colors[ptr + 3] = r;
    colors[ptr + 4] = g;
    colors[ptr + 5] = b;
    colors[ptr + 6] = r;
    colors[ptr + 7] = g;
    colors[ptr + 8] = b;

    ptr += 9;
  }

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const i00 = iz * nx + ix;
      const i10 = iz * nx + (ix + 1);
      const i01 = (iz + 1) * nx + ix;
      const i11 = (iz + 1) * nx + (ix + 1);

      // Pseudo-random diagonal flip breaks visual grid alignment for authentic low-poly facets
      const flip = _env_hash2(ix * 13.7 + (isSouth ? 3 : 1), iz * 17.3) > 0.5;
      const seedA = ix * 97 + iz * 193;
      const seedB = seedA + 53;

      if (flip) {
        pushTriangle(i00, i01, i11, seedA);
        pushTriangle(i00, i11, i10, seedB);
      } else {
        pushTriangle(i00, i01, i10, seedA);
        pushTriangle(i10, i01, i11, seedB);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

// =============================================================================
// Procedural Canvas Textures (Marine Fog Puff & City Window Strips)
// =============================================================================

/**
 * Generates a soft multi-octave radial cloud/mist puff texture whose alpha falls
 * smoothly to strictly 0 well inside the quad edges (zero hard quad borders!).
 */
function _env_createFogTexture(seedOffset = 0) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Deterministic overlapping soft sub-puff lobes
  const lobes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seedOffset * 1.3;
    const rad = i === 0 ? 0.0 : 0.16 + _env_hash2(i + seedOffset * 11, 4.2) * 0.18;
    lobes.push({
      cx: 0.5 + Math.cos(a) * rad,
      cy: 0.5 + Math.sin(a) * rad * 0.82,
      r: 0.28 + _env_hash2(i * 3.1, seedOffset + 9.7) * 0.18,
      w: i === 0 ? 0.85 : 0.52,
    });
  }

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const dy = (v - 0.5) * 2.0;
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const dx = (u - 0.5) * 2.0;
      const dist = Math.hypot(dx, dy);

      // Strict radial edge vignette: guaranteed alpha = 0 for dist >= 0.92
      const edgeFalloff = _env_smoothstep(0.92, 0.15, dist);
      let alpha = 0;

      if (edgeFalloff > 0.0001) {
        let puff = 0;
        for (let k = 0; k < lobes.length; k++) {
          const lb = lobes[k];
          const ld = Math.hypot(u - lb.cx, v - lb.cy) / lb.r;
          if (ld < 1.0) {
            const s = 1.0 - ld * ld;
            puff += s * s * lb.w;
          }
        }
        puff = _env_clamp(puff, 0, 1);

        const n = _env_fbm2(u * 5.2 + seedOffset * 7.3, v * 5.2 - seedOffset * 4.1, 4);
        const wisps = 0.52 + 0.62 * n;
        alpha = _env_clamp(puff * wisps * edgeFalloff * edgeFalloff, 0, 1);
      }

      const idx = (y * size + x) * 4;
      // Subtle warm-white bright cloud center with soft cool-tinted misty rim
      const shade = Math.round(238 + 17 * _env_clamp(1.0 - dist * 0.8, 0, 1));
      data[idx] = shade;
      data[idx + 1] = shade;
      data[idx + 2] = Math.min(255, shade + 2);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp high-contrast procedural skyscraper lit-window strip texture
 * used as `emissiveMap` for the distant San Francisco skyline.
 */
function _env_createCityWindowTexture() {
  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const cols = 16;
  const rows = 44;
  const cellW = width / cols;
  const cellH = height / rows;

  for (let r = 1; r < rows - 1; r++) {
    const floorLitProb = 0.25 + 0.58 * _env_hash2(r * 1.7, 9.3);
    for (let c = 0; c < cols; c++) {
      const rnd = _env_hash2(c * 7.3 + 1.1, r * 11.9 + 2.7);
      if (rnd > floorLitProb) continue;

      // Mix warm golden office amber, soft cream, and cool architectural cyan-white
      const tone = _env_hash2(c * 19.1, r * 23.7);
      let fill = '#ffd89b';
      if (tone > 0.78) {
        fill = '#c9e6ff';
      } else if (tone > 0.45) {
        fill = '#ffe8be';
      } else if (tone < 0.18) {
        fill = '#ffb35c';
      }

      const bright = 0.45 + 0.55 * _env_hash2(c * 31.3, r * 5.1);
      ctx.globalAlpha = bright;
      ctx.fillStyle = fill;
      ctx.fillRect(
        c * cellW + 1.2,
        r * cellH + 1.5,
        Math.max(1.5, cellW - 2.4),
        Math.max(1.4, cellH - 3.0)
      );
    }
  }

  // Luminous penthouse crown strip near the top
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#fff0cc';
  ctx.fillRect(2, 4, width - 4, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// =============================================================================
// Stylized Low-Poly Distant SF Skyline & Point Bonita Coastal Lighthouse
// =============================================================================

function _env_createDistantSkyline(cityLightsMat) {
  const skylineGroup = new THREE.Group();
  skylineGroup.name = 'SanFranciscoSkyline';

  const towerBodyMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.78,
    metalness: 0.22,
    flatShading: true,
  });

  const pyramidBodyMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce0,
    roughness: 0.68,
    metalness: 0.14,
    flatShading: true,
  });

  // Curated cluster of ~45 stylized downtown towers (Financial District + Embarcadero + SoMa)
  const towerCount = 46;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const bodyInst = new THREE.InstancedMesh(unitBox, towerBodyMat, towerCount);
  bodyInst.name = 'SFSkylineTowerCores';

  const windowBox = new THREE.BoxGeometry(1, 1, 1);
  const windowInst = new THREE.InstancedMesh(windowBox, cityLightsMat, towerCount);
  windowInst.name = 'SFSkylineWindowStrips';

  const spireGeo = new THREE.CylinderGeometry(0.18, 0.65, 1, 4);
  const spireMatrices = [];

  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color();
  const palette = [0x4c5664, 0x5c6470, 0x6b6f75, 0x3e4856, 0x7a7670];

  for (let i = 0; i < towerCount; i++) {
    // Organic dense Financial District core around (1210, 825), tapering toward edges
    const a = _env_hash2(i * 3.7, 1.9) * Math.PI * 2;
    const rad = Math.pow(_env_hash2(i * 5.3, 8.1), 0.72);
    const tx = _env_clamp(1225 + Math.cos(a) * rad * 310, 910, 1540);
    const tz = _env_clamp(835 + Math.sin(a) * rad * 285, 565, 1130);

    // Keep immediate Transamerica Pyramid footprint clear
    const distPyramid = Math.hypot(tx - 1185, tz - 770);
    const px = distPyramid < 42 ? tx + 48 : tx;
    const pz = tz;

    const coreProximity = 1.0 - _env_clamp(Math.hypot((px - 1220) / 310, (pz - 835) / 280), 0, 1);
    const w = 12 + _env_hash2(i * 9.1, 2.3) * 16;
    const d = 12 + _env_hash2(i * 2.7, 11.4) * 16;
    const h = 28 + Math.pow(coreProximity, 1.35) * 68 + _env_hash2(i * 13.3, 6.7) * 32;
    const rotY = (_env_hash2(i * 17.1, 4.9) - 0.5) * 0.45;

    const groundY = Math.max(2.0, _env_sampleSouthHeight(px, pz)) - 3.0;

    dummy.position.set(px, groundY + h * 0.5, pz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bodyInst.setMatrixAt(i, dummy.matrix);

    // Subtle per-tower cool/warm architectural tint
    baseColor.setHex(palette[i % palette.length]);
    bodyInst.setColorAt(i, baseColor);

    // Slightly proud glowing window facade overlay
    dummy.position.set(px, groundY + h * 0.52, pz);
    dummy.scale.set(w + 0.42, h * 0.88, d + 0.42);
    dummy.updateMatrix();
    windowInst.setMatrixAt(i, dummy.matrix);

    // Rooftop mechanical crown / antenna on taller downtown towers
    if (h > 64) {
      const crownH = 5 + _env_hash2(i * 4.3, 19.7) * 10;
      dummy.position.set(px, groundY + h + crownH * 0.5, pz);
      dummy.rotation.set(0, rotY + Math.PI * 0.25, 0);
      dummy.scale.set(w * 0.42, crownH, d * 0.42);
      dummy.updateMatrix();
      spireMatrices.push(dummy.matrix.clone());
    }
  }

  bodyInst.instanceMatrix.needsUpdate = true;
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  windowInst.instanceMatrix.needsUpdate = true;
  bodyInst.computeBoundingSphere();
  windowInst.computeBoundingSphere();
  skylineGroup.add(bodyInst);
  skylineGroup.add(windowInst);

  if (spireMatrices.length > 0) {
    const spireInst = new THREE.InstancedMesh(spireGeo, towerBodyMat, spireMatrices.length);
    spireInst.name = 'SFSkylineSpires';
    for (let i = 0; i < spireMatrices.length; i++) {
      spireInst.setMatrixAt(i, spireMatrices[i]);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    spireInst.computeBoundingSphere();
    skylineGroup.add(spireInst);
  }

  // Iconic Stylized Transamerica Pyramid Silhouette (x = 1185, z = 770)
  const pyX = 1185;
  const pyZ = 770;
  const pyGround = Math.max(4.0, _env_sampleSouthHeight(pyX, pyZ)) - 3.0;
  const pyramidGroup = new THREE.Group();
  pyramidGroup.name = 'TransamericaPyramid';
  pyramidGroup.position.set(pyX, pyGround, pyZ);
  pyramidGroup.rotation.y = 0.22;

  const pyHeight = 132;
  const pyShaftGeo = new THREE.CylinderGeometry(1.1, 16.5, pyHeight, 4);
  pyShaftGeo.rotateY(Math.PI * 0.25);
  const pyShaft = new THREE.Mesh(pyShaftGeo, pyramidBodyMat);
  pyShaft.position.y = pyHeight * 0.5;
  pyramidGroup.add(pyShaft);

  // Iconic twin protruding elevator-shaft wings along east/west faces
  const wingGeo = new THREE.BoxGeometry(22.5, 62, 5.2);
  const pyWings = new THREE.Mesh(wingGeo, pyramidBodyMat);
  pyWings.position.y = 54;
  pyramidGroup.add(pyWings);

  // Subtle glowing window shell & luminous crown beacon on the Transamerica Pyramid
  const pyWinGeo = new THREE.CylinderGeometry(2.8, 15.8, pyHeight * 0.72, 4);
  pyWinGeo.rotateY(Math.PI * 0.25);
  const pyWin = new THREE.Mesh(pyWinGeo, cityLightsMat);
  pyWin.position.y = pyHeight * 0.42;
  pyramidGroup.add(pyWin);

  const pyCrownGeo = new THREE.CylinderGeometry(0.35, 2.2, 22, 4);
  pyCrownGeo.rotateY(Math.PI * 0.25);
  const pyCrown = new THREE.Mesh(pyCrownGeo, cityLightsMat);
  pyCrown.position.y = pyHeight - 8;
  pyramidGroup.add(pyCrown);

  skylineGroup.add(pyramidGroup);

  // Scattered distant bayfront city/hillside light clusters (Marina, Embarcadero, Sausalito)
  const lightDotCount = 56;
  const dotGeo = new THREE.BoxGeometry(5.5, 2.4, 5.5);
  const dotInst = new THREE.InstancedMesh(dotGeo, cityLightsMat, lightDotCount);
  dotInst.name = 'BayShorelineCityLights';

  for (let i = 0; i < lightDotCount; i++) {
    let lx;
    let lz;
    let ly;
    if (i < 38) {
      // San Francisco Marina / Presidio / Waterfront stretch
      lx = 360 + _env_hash2(i * 6.1, 3.3) * 1160;
      lz = 605 + _env_hash2(i * 4.7, 9.1) * 440;
      ly = Math.max(3.0, _env_sampleSouthHeight(lx, lz)) + 1.4;
    } else {
      // Charming distant Sausalito hillside lights across the bay (North-East)
      lx = 310 + _env_hash2(i * 8.3, 1.7) * 740;
      lz = -780 - _env_hash2(i * 2.9, 13.7) * 520;
      ly = Math.max(4.0, _env_sampleNorthHeight(lx, lz)) + 1.6;
    }
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, _env_hash2(i * 11.1, 5.5) * Math.PI, 0);
    const s = 0.65 + _env_hash2(i * 3.9, 14.2) * 1.1;
    dummy.scale.set(s, 0.8 + s * 0.4, s);
    dummy.updateMatrix();
    dotInst.setMatrixAt(i, dummy.matrix);
  }
  dotInst.instanceMatrix.needsUpdate = true;
  dotInst.computeBoundingSphere();
  skylineGroup.add(dotInst);

  return skylineGroup;
}

function _env_createCoastalLighthouse() {
  const lhX = -420;
  const lhZ = -620;
  const lhY = _env_sampleNorthHeight(lhX, lhZ);

  const lhGroup = new THREE.Group();
  lhGroup.name = 'PointBonitaLighthouse';
  lhGroup.position.set(lhX, lhY, lhZ);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f6960,
    roughness: 0.92,
    flatShading: true,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xece8df,
    roughness: 0.72,
    flatShading: true,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x9e322a,
    roughness: 0.65,
    flatShading: true,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffd27a,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Rocky cliff masonry foundation plinth (sunk slightly so it never floats)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 5.2, 8), stoneMat);
  plinth.position.y = 0.6;
  lhGroup.add(plinth);

  // Tapered whitewashed lighthouse shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.45, 11.5, 8), whiteMat);
  shaft.position.y = 8.4;
  lhGroup.add(shaft);

  // Gallery ring & red conical cupola roof
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.15, 0.75, 8), roofMat);
  gallery.position.y = 14.3;
  lhGroup.add(gallery);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 2.2, 8), beaconMat);
  lantern.position.y = 15.6;
  lhGroup.add(lantern);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 2.5, 8), roofMat);
  roof.position.y = 17.85;
  lhGroup.add(roof);

  // Tiny charming keeper's cottage beside the lighthouse (sunk 1.4 units into rock perch)
  const cottage = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.0, 4.4), whiteMat);
  cottage.position.set(6.2, 1.1, -2.5);
  cottage.rotation.y = 0.35;
  lhGroup.add(cottage);

  const cottageRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.4, 4), roofMat);
  cottageRoof.position.set(6.2, 4.75, -2.5);
  cottageRoof.rotation.y = 0.35 + Math.PI * 0.25;
  lhGroup.add(cottageRoof);

  return { group: lhGroup, beaconMat };
}

// =============================================================================
// Stylized Low-Poly Articulated Seagull Geometry
// =============================================================================

function _env_createSeagullBodyGeometry() {
  // Slender stylized gull fuselage facing +Z (nose at +1.0, tail fan at -0.95)
  const positions = new Float32Array([
    // Upper-left nose-to-back
    0.0, 0.08, 0.95,    0.20, 0.14, 0.18,    0.0, 0.22, 0.12,
    // Upper-right nose-to-back
    0.0, 0.08, 0.95,    0.0, 0.22, 0.12,    -0.20, 0.14, 0.18,
    // Lower-left nose-to-belly
    0.0, 0.08, 0.95,    0.0, -0.14, 0.18,    0.20, 0.14, 0.18,
    // Lower-right nose-to-belly
    0.0, 0.08, 0.95,   -0.20, 0.14, 0.18,    0.0, -0.14, 0.18,
    // Mid-body to tail (upper-left)
    0.20, 0.14, 0.18,   0.0, 0.06, -0.78,    0.0, 0.22, 0.12,
    // Mid-body to tail (upper-right)
   -0.20, 0.14, 0.18,   0.0, 0.22, 0.12,     0.0, 0.06, -0.78,
    // Mid-body to tail (lower-left)
    0.20, 0.14, 0.18,   0.0, -0.14, 0.18,    0.0, 0.06, -0.78,
    // Mid-body to tail (lower-right)
   -0.20, 0.14, 0.18,   0.0, 0.06, -0.78,    0.0, -0.14, 0.18,
    // Fan tail feather
    0.0, 0.07, -0.58,   0.28, 0.05, -1.04,  -0.28, 0.05, -1.04,
  ]);

  const colors = new Float32Array(positions.length);
  const cWhite = new THREE.Color(0xe6eaef);
  const cSlate = new THREE.Color(0x6e7b8b);
  for (let i = 0; i < positions.length; i += 3) {
    const z = positions[i + 2];
    const col = z < -0.65 ? cSlate : cWhite;
    colors[i] = col.r;
    colors[i + 1] = col.g;
    colors[i + 2] = col.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated low-poly gull wing strictly hinged at the shoulder (0, 0, 0).
 * side = +1 builds Left Wing (+X), side = -1 builds Right Wing (-X).
 */
function _env_createSeagullWingGeometry(side) {
  const s = side;
  // Classic gull M-camber silhouette: inner arm arches gently up/forward, outer primary sweeps back
  const pts = [
    // Inner wing panel (2 triangles)
    [0.0, 0.02, 0.28], [s * 0.96, 0.16, 0.34], [s * 0.92, 0.11, -0.24],
    [0.0, 0.02, 0.28], [s * 0.92, 0.11, -0.24], [0.0, -0.02, -0.26],
    // Outer swept primary feathers (2 triangles tapering to crisp dark tip)
    [s * 0.96, 0.16, 0.34], [s * 2.25, -0.04, -0.34], [s * 1.58, 0.04, -0.36],
    [s * 0.96, 0.16, 0.34], [s * 1.58, 0.04, -0.36], [s * 0.92, 0.11, -0.24],
  ];

  const positions = new Float32Array(pts.length * 3);
  const colors = new Float32Array(pts.length * 3);
  const cInner = new THREE.Color(0xe2e6ec);
  const cMid = new THREE.Color(0x9aa5b4);
  const cTip = new THREE.Color(0x2d3542);
  const tmp = new THREE.Color();

  for (let i = 0; i < pts.length; i++) {
    const [x, y, z] = pts[i];
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const spanT = _env_clamp(Math.abs(x) / 2.25, 0, 1);
    if (spanT < 0.55) {
      tmp.copy(cInner).lerp(cMid, spanT / 0.55);
    } else {
      tmp.copy(cMid).lerp(cTip, (spanT - 0.55) / 0.45);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// =============================================================================
// Public Factory: Procedural Sky, Coastal Headlands, Skyline, Marine Fog & Seagulls
// =============================================================================

export function createEnvironmentAndSky() {
  const defaultPreset = LIGHTING_PRESETS.sunset;
  const group = new THREE.Group();
  group.name = 'EnvironmentAndSky';

  // ---------------------------------------------------------------------------
  // 1. Procedural Atmospheric Sky Dome
  // ---------------------------------------------------------------------------
  const skyUniforms = {
    uSkyZenith: { value: new THREE.Color(defaultPreset.skyZenith) },
    uSkyMid: { value: new THREE.Color(defaultPreset.skyMid) },
    uSkyHorizon: { value: new THREE.Color(defaultPreset.skyHorizon) },
    uSkyGlow: { value: new THREE.Color(defaultPreset.skyGlow) },
    uSunDir: { value: new THREE.Vector3(...defaultPreset.sunDirection).normalize() },
    uSunDiscColor: { value: new THREE.Color(defaultPreset.sunDiscColor) },
    uStarIntensity: { value: defaultPreset.starIntensity },
    uTime: { value: 0.0 },
  };

  const skyGeo = new THREE.SphereGeometry(3600, 40, 28);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: _env_SKY_VERTEX_SHADER,
    fragmentShader: _env_SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'AtmosphericSkyDome';
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  // ---------------------------------------------------------------------------
  // 2. Stylized Low-Poly Marin Headlands (North) & SF Presidio Bluffs (South)
  // ---------------------------------------------------------------------------
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.02,
  });

  // Non-uniform X coordinates: fine resolution around bridge corridor (|x| <= 36),
  // dramatic broad low-poly coastal ridges further out
  const northXs = [
    -2200, -2000, -1800, -1620, -1450, -1290, -1140, -1000, -870, -750, -640,
    -540, -460, -420, -380, -310, -245, -185, -130, -88, -56, -34, -22, -13,
    -6, 0, 6, 13, 22, 34, 56, 88, 130, 185, 250, 325, 415, 520, 640, 775, 925,
    1090, 1270, 1470, 1710, 2000,
  ];
  const northZs = [
    -475, -492, -504, -518, -536, -558, -584, -606, -620, -640, -660, -678, -700,
    -735, -780, -835, -900, -980, -1075, -1185, -1310, -1455, -1620, -1820,
    -2080, -2400,
  ];

  const northHeadlandsMesh = _env_buildTerrainMesh({
    name: 'MarinHeadlandsNorth',
    xs: northXs,
    zs: northZs,
    sampleHeight: _env_sampleNorthHeight,
    isSouth: false,
    material: terrainMat,
  });

  const southXs = [
    -1800, -1620, -1440, -1270, -1110, -960, -820, -690, -570, -460, -365,
    -280, -205, -140, -92, -58, -34, -22, -13, -6, 0, 6, 13, 22, 34, 58, 92,
    140, 205, 285, 380, 490, 610, 740, 880, 1020, 1160, 1310, 1465, 1630,
    1840, 2100,
  ];
  const southZs = [
    475, 492, 504, 518, 536, 558, 584, 612, 640, 660, 678, 700, 735, 780, 835,
    905, 990, 1090, 1210, 1355, 1525, 1740, 2100,
  ];

  const southPresidioMesh = _env_buildTerrainMesh({
    name: 'PresidioBluffsSouth',
    xs: southXs,
    zs: southZs,
    sampleHeight: _env_sampleSouthHeight,
    isSouth: true,
    material: terrainMat,
  });

  const terrainMeshes = [northHeadlandsMesh, southPresidioMesh];
  group.add(northHeadlandsMesh);
  group.add(southPresidioMesh);

  // ---------------------------------------------------------------------------
  // 3. Distant San Francisco Bay Skyline & Point Bonita Coastal Lighthouse
  // ---------------------------------------------------------------------------
  const cityWindowTex = _env_createCityWindowTexture();
  const cityLightsMat = new THREE.MeshStandardMaterial({
    color: 0x222936,
    emissive: 0xffd599,
    emissiveMap: cityWindowTex,
    emissiveIntensity: 1.5,
    roughness: 0.42,
    metalness: 0.35,
  });

  const skylineGroup = _env_createDistantSkyline(cityLightsMat);
  group.add(skylineGroup);

  const lighthouse = _env_createCoastalLighthouse();
  group.add(lighthouse.group);

  // ---------------------------------------------------------------------------
  // 4. Iconic San Francisco Bay Low-Altitude Drifting Marine Fog Banks
  // ---------------------------------------------------------------------------
  const fogLayerGroup = new THREE.Group();
  fogLayerGroup.name = 'MarineFogBanks';
  group.add(fogLayerGroup);

  const fogTextures = [_env_createFogTexture(0), _env_createFogTexture(1)];
  const fogPlaneGeo = new THREE.PlaneGeometry(1, 1);

  const fogBanks = [];
  const fogCount = 34;
  const fogMinX = -1150;
  const fogMaxX = 1150;
  const fogSpanX = fogMaxX - fogMinX;

  // Curated mix of strait-skimming banks, tower-base tendrils, and Marin coastal saddle wisps
  for (let i = 0; i < fogCount; i++) {
    const r1 = _env_hash2(i * 4.3 + 1.1, 7.9);
    const r2 = _env_hash2(i * 8.7 + 2.3, 3.1);
    const r3 = _env_hash2(i * 12.1 + 5.7, 11.3);
    const r4 = _env_hash2(i * 15.9 + 9.1, 2.7);

    // Distribute across the Golden Gate strait, flanking towers, and coastal bluffs
    let initX = _env_lerp(fogMinX + 80, fogMaxX - 80, (i + 0.5) / fogCount) + (r1 - 0.5) * 140;
    let baseZ;
    let baseY;
    let scaleX;
    let scaleY;
    let baseOpacity;

    if (i < 14) {
      // Low bay-hugging marine mist curling around North/South tower piers & under main span
      baseZ = _env_lerp(-440, 440, r2);
      baseY = 5.5 + r3 * 16.5; // y ∈ [5.5, 22]
      scaleX = 210 + r4 * 190;
      scaleY = 140 + r1 * 130;
      baseOpacity = 0.56 + r3 * 0.34;
    } else if (i < 25) {
      // Mid-altitude Golden Gate fog ribbons sweeping past towers & cables
      baseZ = _env_lerp(-580, 560, r2);
      baseY = 20.0 + r3 * 17.0; // y ∈ [20, 37]
      scaleX = 240 + r4 * 210;
      scaleY = 160 + r1 * 155;
      baseOpacity = 0.44 + r4 * 0.32;
    } else {
      // High Marin Headlands & Presidio coastal saddle wisps spilling over cliffs
      baseZ = i % 2 === 0 ? _env_lerp(-860, -420, r2) : _env_lerp(420, 780, r2);
      baseY = 31.0 + r3 * 16.5; // y ∈ [31, 47.5]
      scaleX = 280 + r4 * 200;
      scaleY = 180 + r1 * 150;
      baseOpacity = 0.40 + r2 * 0.32;
    }

    const mat = new THREE.MeshBasicMaterial({
      map: fogTextures[i % fogTextures.length],
      color: new THREE.Color(defaultPreset.fogLayerColor),
      transparent: true,
      opacity: baseOpacity * defaultPreset.fogLayerOpacity * 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });

    const mesh = new THREE.Mesh(fogPlaneGeo, mat);
    mesh.name = `MarineFogBank_${i}`;
    mesh.position.set(initX, baseY, baseZ);
    mesh.scale.set(scaleX, scaleY, 1);

    // Primarily horizontal layers with subtle poetic coastal tilt & yaw
    const tiltX = -Math.PI * 0.5 + (r1 - 0.5) * 0.24;
    const tiltY = (r2 - 0.5) * 0.16;
    const spinZ = r3 * Math.PI * 2;
    mesh.rotation.set(tiltX, tiltY, spinZ);
    mesh.renderOrder = 2;
    fogLayerGroup.add(mesh);

    fogBanks.push({
      mesh,
      material: mat,
      x: initX,
      baseY,
      baseZ,
      driftSpeed: 4.5 + r4 * 7.2, // Steady Pacific (-X) -> Bay (+X) marine drift
      bobAmp: 0.7 + r1 * 1.4,
      bobFreq: 0.16 + r2 * 0.18,
      pulseFreq: 0.20 + r3 * 0.22,
      phase: r4 * Math.PI * 2,
      spinRate: (r1 - 0.5) * 0.015,
      baseOpacity,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Animated Silhouetted Seagulls (14 Articulated Low-Poly Gulls)
  // ---------------------------------------------------------------------------
  const seagullGroup = new THREE.Group();
  seagullGroup.name = 'BaySeagulls';
  group.add(seagullGroup);

  const seagullBodyGeo = _env_createSeagullBodyGeometry();
  const seagullLeftWingGeo = _env_createSeagullWingGeometry(1);
  const seagullRightWingGeo = _env_createSeagullWingGeometry(-1);
  const seagullMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.04,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // 14 graceful elliptical & figure-eight aerial flight paths over the bay & towers (y ∈ [55, 135])
  const seagullSpecs = [
    // Prominent soaring gulls right near establishing aerial sightlines & South Tower
    { cx: 95,  cz: 265, rx: 95,  rz: 72,  baseY: 74,  yAmp: 8,  speed: 0.26, fig8: false, scale: 1.22, phase: 0.2,  flapPeriod: 5.4, dir: 1 },
    { cx: 52,  cz: 175, rx: 115, rz: 85,  baseY: 88,  yAmp: 9,  speed: 0.22, fig8: true,  scale: 1.18, phase: 1.5,  flapPeriod: 6.1, dir: -1 },
    { cx: 140, cz: 310, rx: 82,  rz: 64,  baseY: 66,  yAmp: 6,  speed: 0.30, fig8: false, scale: 1.15, phase: 2.9,  flapPeriod: 4.8, dir: 1 },
    { cx: -25, cz: 295, rx: 90,  rz: 78,  baseY: 112, yAmp: 9,  speed: 0.24, fig8: false, scale: 1.12, phase: 4.1,  flapPeriod: 5.8, dir: -1 },
    // Mid-span & main cable aerial flock
    { cx: 18,  cz: 40,  rx: 135, rz: 105, baseY: 82,  yAmp: 10, speed: 0.21, fig8: true,  scale: 1.20, phase: 0.8,  flapPeriod: 6.4, dir: 1 },
    { cx: -65, cz: -35, rx: 120, rz: 90,  baseY: 64,  yAmp: 7,  speed: 0.27, fig8: false, scale: 1.14, phase: 2.2,  flapPeriod: 5.1, dir: -1 },
    { cx: 75,  cz: -95, rx: 105, rz: 88,  baseY: 102, yAmp: 11, speed: 0.23, fig8: false, scale: 1.16, phase: 3.6,  flapPeriod: 5.9, dir: 1 },
    { cx: -110, cz: 120, rx: 110, rz: 82, baseY: 94,  yAmp: 8,  speed: 0.25, fig8: true,  scale: 1.18, phase: 5.0,  flapPeriod: 5.3, dir: -1 },
    // North Tower & Marin Headlands thermal riders
    { cx: 28,  cz: -290, rx: 96,  rz: 80, baseY: 122, yAmp: 9,  speed: 0.24, fig8: false, scale: 1.22, phase: 1.1,  flapPeriod: 6.2, dir: 1 },
    { cx: -70, cz: -340, rx: 115, rz: 84, baseY: 108, yAmp: 10, speed: 0.22, fig8: true,  scale: 1.16, phase: 2.6,  flapPeriod: 5.7, dir: -1 },
    { cx: 125, cz: -210, rx: 92,  rz: 70, baseY: 78,  yAmp: 7,  speed: 0.28, fig8: false, scale: 1.10, phase: 4.5,  flapPeriod: 4.9, dir: 1 },
    // Wide bay & high Pacific thermal circles
    { cx: 185, cz: 110, rx: 110, rz: 85,  baseY: 98,  yAmp: 10, speed: 0.20, fig8: false, scale: 1.18, phase: 0.5,  flapPeriod: 6.5, dir: -1 },
    { cx: -145, cz: -140, rx: 125, rz: 95, baseY: 124, yAmp: 8, speed: 0.19, fig8: false, scale: 1.20, phase: 3.2,  flapPeriod: 6.0, dir: 1 },
    { cx: 45,  cz: 385, rx: 88,  rz: 66,  baseY: 62,  yAmp: 6,  speed: 0.29, fig8: true,  scale: 1.14, phase: 5.4,  flapPeriod: 5.0, dir: 1 },
  ];

  const seagulls = [];
  const seagullRecords = [];

  for (let i = 0; i < seagullSpecs.length; i++) {
    const spec = seagullSpecs[i];
    const gull = new THREE.Group();
    gull.name = `Seagull_${i}`;
    gull.scale.setScalar(spec.scale);

    const bodyMesh = new THREE.Mesh(seagullBodyGeo, seagullMat);
    bodyMesh.name = 'Body';
    gull.add(bodyMesh);

    const leftWing = new THREE.Mesh(seagullLeftWingGeo, seagullMat);
    leftWing.name = 'LeftWing';
    leftWing.position.set(0.14, 0.08, 0.05);
    gull.add(leftWing);

    const rightWing = new THREE.Mesh(seagullRightWingGeo, seagullMat);
    rightWing.name = 'RightWing';
    rightWing.position.set(-0.14, 0.08, 0.05);
    gull.add(rightWing);

    // Expose articulated references & live wing angle directly on the gull group & userData
    gull.leftWing = leftWing;
    gull.rightWing = rightWing;
    gull.wingAngle = 0;
    gull.userData = {
      index: i,
      leftWing,
      rightWing,
      wingAngle: 0,
      orbit: spec,
    };

    seagullGroup.add(gull);
    seagulls.push(gull);
    seagullRecords.push({
      gull,
      leftWing,
      rightWing,
      spec,
      flapPhaseOffset: (i / seagullSpecs.length) * Math.PI * 2,
      cycleOffset: (i * 0.37) % 1.0,
    });
  }

  // Reusable scratch vectors for zero-GC per-frame seagull kinematics
  const _posNow = new THREE.Vector3();
  const _posNext = new THREE.Vector3();
  const _posPrev = new THREE.Vector3();
  const _vel = new THREE.Vector3();
  const _acc = new THREE.Vector3();
  const _leftAxis = new THREE.Vector3();
  const _upWorld = new THREE.Vector3(0, 1, 0);

  function _sampleSeagullPos(spec, t, out) {
    const theta = t * spec.speed * spec.dir + spec.phase;
    let x;
    let z;
    if (spec.fig8) {
      x = spec.cx + Math.sin(theta) * spec.rx;
      z = spec.cz + Math.sin(theta * 2.0) * spec.rz * 0.62;
    } else {
      x = spec.cx + Math.cos(theta) * spec.rx;
      z = spec.cz + Math.sin(theta) * spec.rz;
    }
    const y = _env_clamp(
      spec.baseY + Math.sin(theta * 1.5 + spec.phase) * spec.yAmp,
      55,
      135
    );
    return out.set(x, y, z);
  }

  // ---------------------------------------------------------------------------
  // 6. Atmosphere & Per-Frame Update Controller
  // ---------------------------------------------------------------------------
  const atmosphereState = {
    fogColor: new THREE.Color(defaultPreset.fogLayerColor),
    fogBaseOpacity: defaultPreset.fogLayerOpacity,
    fogMultiplier: 0.65,
    cityGlow: defaultPreset.cityGlow,
    lastElapsed: 0,
  };

  function _refreshFogOpacities(elapsed) {
    const mult = Math.max(0, atmosphereState.fogMultiplier);
    const baseOp = Math.max(0, atmosphereState.fogBaseOpacity);
    const visible = mult > 0.001 && baseOp > 0.001;
    fogLayerGroup.visible = visible;

    for (let i = 0; i < fogBanks.length; i++) {
      const b = fogBanks[i];
      if (!visible) {
        b.material.opacity = 0;
        continue;
      }
      // Smooth edge fade in from Pacific (-X) and out over Bay (+X)
      const edgeIn = _env_smoothstep(fogMinX, fogMinX + 260, b.x);
      const edgeOut = _env_smoothstep(fogMaxX, fogMaxX - 260, b.x);
      const edgeFade = edgeIn * edgeOut;
      const breathe = 0.86 + 0.14 * Math.sin(elapsed * b.pulseFreq + b.phase);
      b.material.opacity = _env_clamp(
        b.baseOpacity * baseOp * mult * edgeFade * breathe,
        0,
        0.92
      );
    }
  }

  function applyAtmosphere(params = {}) {
    if (!params || typeof params !== 'object') return;

    // Sky dome uniforms
    if (params.skyZenith !== undefined) _env_setColor(skyUniforms.uSkyZenith.value, params.skyZenith);
    if (params.skyMid !== undefined) _env_setColor(skyUniforms.uSkyMid.value, params.skyMid);
    if (params.skyHorizon !== undefined) _env_setColor(skyUniforms.uSkyHorizon.value, params.skyHorizon);
    if (params.skyGlow !== undefined) _env_setColor(skyUniforms.uSkyGlow.value, params.skyGlow);
    if (params.sunDiscColor !== undefined) _env_setColor(skyUniforms.uSunDiscColor.value, params.sunDiscColor);
    if (params.sunDirection !== undefined) _env_setDirection(skyUniforms.uSunDir.value, params.sunDirection);
    if (params.sunDir !== undefined) _env_setDirection(skyUniforms.uSunDir.value, params.sunDir);
    if (typeof params.starIntensity === 'number') {
      skyUniforms.uStarIntensity.value = _env_clamp(params.starIntensity, 0, 1.5);
    }

    // Marine fog bank tint & density scaling
    if (params.fogLayerColor !== undefined) {
      _env_setColor(atmosphereState.fogColor, params.fogLayerColor);
      for (let i = 0; i < fogBanks.length; i++) {
        fogBanks[i].material.color.copy(atmosphereState.fogColor);
      }
    }
    if (typeof params.fogLayerOpacity === 'number') {
      atmosphereState.fogBaseOpacity = Math.max(0, params.fogLayerOpacity);
    }
    if (typeof params.fogMultiplier === 'number') {
      atmosphereState.fogMultiplier = Math.max(0, params.fogMultiplier);
    }
    _refreshFogOpacities(atmosphereState.lastElapsed);

    // Distant San Francisco skyline window glow & lighthouse beacon intensity
    if (typeof params.cityGlow === 'number') {
      atmosphereState.cityGlow = Math.max(0, params.cityGlow);
      const g = atmosphereState.cityGlow;
      cityLightsMat.emissiveIntensity = g <= 0.005 ? 0.0 : 0.35 + g * 2.55;
      lighthouse.beaconMat.emissiveIntensity = 0.25 + g * 3.0;
    }
  }

  function update(dt, elapsed) {
    const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : atmosphereState.lastElapsed + safeDt;
    atmosphereState.lastElapsed = safeElapsed;

    // 1. Advance drifting sky cirrus clouds & twinkling starfield
    skyUniforms.uTime.value = safeElapsed;

    // 2. Drift San Francisco Bay marine fog banks West (-X) -> East (+X) with smooth wrap
    for (let i = 0; i < fogBanks.length; i++) {
      const b = fogBanks[i];
      b.x += b.driftSpeed * safeDt;
      if (b.x > fogMaxX) {
        b.x -= fogSpanX;
      }
      const bobY = Math.sin(safeElapsed * b.bobFreq + b.phase) * b.bobAmp;
      b.mesh.position.set(b.x, b.baseY + bobY, b.baseZ);
      b.mesh.rotation.z += b.spinRate * safeDt;
    }
    _refreshFogOpacities(safeElapsed);

    // 3. Gentle coastal lighthouse rotating beacon pulse
    const lhPulse = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(safeElapsed * 1.45), 3.0);
    lighthouse.beaconMat.emissiveIntensity =
      (0.2 + atmosphereState.cityGlow * 2.9) * (0.45 + 0.85 * lhPulse);

    // 4. Animate 14 articulated seagulls along soaring ellipses/figure-8s with flap-and-glide cycles
    const eps = 0.05;
    for (let i = 0; i < seagullRecords.length; i++) {
      const rec = seagullRecords[i];
      const { gull, leftWing, rightWing, spec } = rec;

      _sampleSeagullPos(spec, safeElapsed, _posNow);
      _sampleSeagullPos(spec, safeElapsed + eps, _posNext);
      _sampleSeagullPos(spec, safeElapsed - eps, _posPrev);

      // Realistic soar-and-flap cycle (~58% rhythmic flapping burst, ~42% dihedral glide)
      const cycleU = (((safeElapsed / spec.flapPeriod) + rec.cycleOffset) % 1 + 1) % 1;
      const flapEnvelope =
        _env_smoothstep(0.0, 0.12, cycleU) * (1.0 - _env_smoothstep(0.48, 0.62, cycleU));
      const flapOsc = Math.sin(safeElapsed * 7.8 + rec.flapPhaseOffset);
      const glideDihedral = 0.13 + 0.03 * Math.sin(safeElapsed * 1.6 + rec.flapPhaseOffset);
      const wingAngle = _env_lerp(glideDihedral, 0.08 + flapOsc * 0.52, flapEnvelope);

      // Subtle vertical body counter-bob during active wingbeats
      _posNow.y -= flapOsc * 0.22 * flapEnvelope;

      gull.position.copy(_posNow);

      // Orient gull tangent to flight velocity and bank naturally into turns
      _vel.subVectors(_posNext, _posPrev).multiplyScalar(0.5 / eps);
      _acc.addVectors(_posNext, _posPrev).addScaledVector(_posNow, -2).multiplyScalar(1 / (eps * eps));

      if (_vel.lengthSq() > 1e-6) {
        gull.up.copy(_upWorld);
        gull.lookAt(_posNow.x + _vel.x, _posNow.y + _vel.y, _posNow.z + _vel.z);

        // Compute horizontal left axis = up × forward; positive lateral accel -> bank left (-rollZ)
        _leftAxis.crossVectors(_upWorld, _vel);
        if (_leftAxis.lengthSq() > 1e-6) {
          _leftAxis.normalize();
          const latAccel = _acc.dot(_leftAxis);
          const bankAngle = _env_clamp(-latAccel * 0.095, -0.52, 0.52);
          gull.rotateZ(bankAngle);
        }
      }

      // Apply symmetric wing hinge angles around shoulder Z axis
      leftWing.rotation.z = wingAngle;
      rightWing.rotation.z = -wingAngle;
      gull.wingAngle = wingAngle;
      gull.userData.wingAngle = wingAngle;
    }
  }

  // Initialize default sunset atmosphere & frame-0 positions cleanly
  applyAtmosphere({
    ...defaultPreset,
    fogMultiplier: atmosphereState.fogMultiplier,
  });
  update(0, 0);

  return {
    group,
    skyMesh,
    skyUniforms,
    fogLayerGroup,
    seagulls,
    terrainMeshes,
    cityLightsMat,
    applyAtmosphere,
    update,
  };
}
