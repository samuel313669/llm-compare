import * as THREE from 'three';
import { BRIDGE_CONFIG, LIGHTING_PRESETS } from '../config.js';

// Shared Gerstner-style macro bay swell definitions (used in JS vessel bobbing,
// ocean vertex shader, and wave-conforming vessel wake shaders for exact alignment).
// Wavelengths (116..279 units) stay cleanly above the 7200/140 = 51.4-unit grid Nyquist limit.
const _water_MACRO_WAVES = Object.freeze([
  { dx: 0.9207, dz: 0.3902, k: 0.0225, amp: 0.22, steep: 0.14, speed: 0.92 },
  { dx: 0.7412, dz: -0.6713, k: 0.0315, amp: 0.16, steep: 0.13, speed: 1.14 },
  { dx: -0.4106, dz: 0.9118, k: 0.0435, amp: 0.11, steep: 0.11, speed: 1.38 },
  { dx: 0.3193, dz: 0.9477, k: 0.0540, amp: 0.07, steep: 0.10, speed: 1.62 },
]);

const _water_SWELL_GLSL = /* glsl */ `
float baySwellFade(vec2 p) {
  return 1.0 - smoothstep(1050.0, 2650.0, length(p));
}

float baySwellHeight(vec2 p, float t) {
  float fade = baySwellFade(p);
  float h = 0.0;
  h += 0.22 * sin(dot(vec2( 0.9207,  0.3902), p) * 0.0225 - t * 0.92);
  h += 0.16 * sin(dot(vec2( 0.7412, -0.6713), p) * 0.0315 - t * 1.14);
  h += 0.11 * sin(dot(vec2(-0.4106,  0.9118), p) * 0.0435 - t * 1.38);
  h += 0.07 * sin(dot(vec2( 0.3193,  0.9477), p) * 0.0540 - t * 1.62);
  return h * fade;
}
`;

const _water_VERTEX_SHADER = /* glsl */ `
uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vMacroNormal;
varying float vWaveHeight;

${_water_SWELL_GLSL}

void applyGerstner(
  vec2 baseXZ,
  vec2 dir,
  float k,
  float amp,
  float steep,
  float speed,
  float fade,
  inout vec3 disp,
  inout vec3 tangX,
  inout vec3 tangZ
) {
  float a = amp * fade;
  float phase = dot(dir, baseXZ) * k - uTime * speed;
  float c = cos(phase);
  float s = sin(phase);
  float qa = steep * a;
  float qak = qa * k;
  float ak = a * k;

  disp.x += dir.x * qa * c;
  disp.z += dir.y * qa * c;
  disp.y += a * s;

  tangX.x -= dir.x * dir.x * qak * s;
  tangX.y += dir.x * ak * c;
  tangX.z -= dir.x * dir.y * qak * s;

  tangZ.x -= dir.x * dir.y * qak * s;
  tangZ.y += dir.y * ak * c;
  tangZ.z -= dir.y * dir.y * qak * s;
}

void main() {
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  vec2 p = baseWorld.xz;
  float fade = baySwellFade(p);

  vec3 disp = vec3(0.0);
  vec3 tangX = vec3(1.0, 0.0, 0.0);
  vec3 tangZ = vec3(0.0, 0.0, 1.0);

  applyGerstner(p, vec2( 0.9207,  0.3902), 0.0225, 0.22, 0.14, 0.92, fade, disp, tangX, tangZ);
  applyGerstner(p, vec2( 0.7412, -0.6713), 0.0315, 0.16, 0.13, 1.14, fade, disp, tangX, tangZ);
  applyGerstner(p, vec2(-0.4106,  0.9118), 0.0435, 0.11, 0.11, 1.38, fade, disp, tangX, tangZ);
  applyGerstner(p, vec2( 0.3193,  0.9477), 0.0540, 0.07, 0.10, 1.62, fade, disp, tangX, tangZ);

  vec4 displacedWorld = vec4(baseWorld.xyz + disp, 1.0);
  vWorldPos = displacedWorld.xyz;
  vWaveHeight = disp.y;
  vMacroNormal = normalize(cross(tangZ, tangX));

  gl_Position = projectionMatrix * viewMatrix * displacedWorld;
}
`;

const _water_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uWaterDeep;
uniform vec3 uWaterShallow;
uniform vec3 uWaterSunColor;
uniform float uWaterSunStrength;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uBridgeLightsIntensity;
uniform float uTowerZ;

varying vec3 vWorldPos;
varying vec3 vMacroNormal;
varying float vWaveHeight;

float waterLuminance(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Evaluates one sharpened trochoidal wave octave with distance anti-aliasing.
void accumWaveOctave(
  vec2 p,
  vec2 dir,
  float k,
  float slopeAmp,
  float speed,
  float phaseShift,
  float camDist,
  inout vec2 grad,
  inout float heightAccum
) {
  float aa = 1.0 / (1.0 + pow(camDist * k * 0.00145, 1.75));
  float ph = dot(dir, p) * k - uTime * speed + phaseShift;
  float s1 = sin(ph);
  float c1 = cos(ph);
  float s2 = sin(2.0 * ph);
  float c2 = cos(2.0 * ph);

  // Height of trochoidal-like wave: sin(ph) - 0.14 * cos(2*ph)
  // Exact derivative wrt ph: cos(ph) + 0.28 * sin(2*ph)
  float dH = (c1 + 0.28 * s2) * slopeAmp * aa;
  grad += dir * dH;
  heightAccum += (s1 - 0.14 * c2) * slopeAmp * aa;
}

// Computes organic churning seafoam collar, concentric tidal surge rings,
// and East-West Golden Gate tidal current lee wake around an elliptical pier/fender.
float pierFoamField(vec2 worldXZ, vec2 center, vec2 radii, float waveNoise) {
  vec2 rel = worldXZ - center;
  float k0 = length(rel / radii);
  float k1 = length(rel / (radii * radii));
  float sd = (k0 < 0.05) ? -min(radii.x, radii.y) : (k0 * (k0 - 1.0) / max(k1, 0.0001));

  // Quick bailout outside pier influence radius
  if (sd > 65.0) return 0.0;

  // 1. Churning seafoam collar directly hugging the concrete pier/fender waterline
  float collarEdge = 3.5 + waveNoise * 1.8 + 0.65 * sin(uTime * 1.7 + rel.x * 0.22);
  float collar = smoothstep(collarEdge, -0.2, sd) * smoothstep(-2.4, 0.15, sd);

  // 2. Animated concentric tidal surge & breaking wash rings radiating outward
  float ringWave = 0.5 + 0.5 * sin(sd * 0.92 - uTime * 2.05 + waveNoise * 2.5);
  float ringBands = pow(max(ringWave, 0.0001), 3.0);
  float ringEnv = smoothstep(22.0, 2.2, sd) * smoothstep(-0.4, 1.4, sd);
  float rings = ringBands * ringEnv * smoothstep(-0.35, 0.72, waveNoise);

  // 3. Incoming flood-tide turbulent wake trailing East (+X) behind the pier
  float wakeX = smoothstep(-2.0, 12.0, rel.x) * smoothstep(56.0, 9.0, rel.x);
  float wakeSpread = radii.y * (1.02 + max(rel.x, 0.0) * 0.022);
  float lateral = abs(rel.y) / max(wakeSpread, 1.0);
  float wakeCore = smoothstep(1.32, 0.28, lateral) * wakeX * smoothstep(0.0, 2.0, sd);
  float wakeEddies = smoothstep(0.18, 0.88, 0.5 + 0.5 * sin(rel.x * 0.44 - uTime * 2.5 + waveNoise * 3.1));
  float leeWake = wakeCore * wakeEddies * 0.44;

  return clamp(collar * 0.86 + rings * 0.46 + leeWake, 0.0, 1.0);
}

void main() {
  vec2 p = vWorldPos.xz;
  vec3 toCam = cameraPosition - vWorldPos;
  float camDist = length(toCam);
  vec3 V = toCam / max(camDist, 0.0001);
  vec3 L = normalize(uSunDir);

  // ---------------------------------------------------------------------------
  // 1. Multi-Octave Animated Wave Normals (10 intersecting frequencies + warp)
  // ---------------------------------------------------------------------------
  vec2 gradBroad = vec2(0.0);
  float hBroad = 0.0;

  // Medium bay waves (contribute to both reflection normal and detail normal)
  accumWaveOctave(p, vec2( 0.942,  0.336), 0.072, 0.038, 1.38, 0.0, camDist, gradBroad, hBroad);
  accumWaveOctave(p, vec2( 0.784, -0.621), 0.118, 0.045, 1.76, 1.4, camDist, gradBroad, hBroad);
  accumWaveOctave(p, vec2(-0.362,  0.932), 0.188, 0.052, 2.22, 2.7, camDist, gradBroad, hBroad);
  accumWaveOctave(p, vec2( 0.525,  0.851), 0.295, 0.056, 2.74, 0.9, camDist, gradBroad, hBroad);

  // Organic domain warp driven by medium swell phase
  float warp = hBroad * 4.2;
  vec2 gradFine = gradBroad;
  float hFine = hBroad;

  // Wind-driven bay chop & capillary ripples
  accumWaveOctave(p, vec2(-0.842,  0.539), 0.475, 0.060, 3.35, warp * 0.65, camDist, gradFine, hFine);
  accumWaveOctave(p, vec2( 0.241, -0.971), 0.790, 0.058, 4.10, -warp * 0.80, camDist, gradFine, hFine);
  accumWaveOctave(p, vec2( 0.961, -0.276), 1.320, 0.050, 4.95, warp * 1.05, camDist, gradFine, hFine);
  accumWaveOctave(p, vec2(-0.614, -0.789), 2.250, 0.042, 6.05, -warp * 1.15, camDist, gradFine, hFine);
  // High-frequency drifting capillary shimmer (naturally filtered out at long distance)
  accumWaveOctave(p, vec2( 0.398,  0.917), 3.850, 0.032, 7.20, warp * 1.35, camDist, gradFine, hFine);
  accumWaveOctave(p, vec2(-0.918, -0.396), 6.200, 0.024, 8.60, -warp * 1.45, camDist, gradFine, hFine);

  vec3 macroN = normalize(vMacroNormal);
  vec3 N_refl = normalize(vec3(macroN.x - gradBroad.x * 0.75, macroN.y, macroN.z - gradBroad.y * 0.75));
  vec3 N_detail = normalize(vec3(macroN.x - gradFine.x, macroN.y, macroN.z - gradFine.y));
  vec3 N_blend = normalize(mix(N_refl, N_detail, 0.55));

  // ---------------------------------------------------------------------------
  // 2. Physically-Inspired Schlick Fresnel & Deep/Shallow Bay Water Body
  // ---------------------------------------------------------------------------
  float NdotV = clamp(dot(N_blend, V), 0.001, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

  // Coastal & headland shoaling: deeper in center Golden Gate channel, slightly shallower near headlands/piers
  float channelShoal = smoothstep(230.0, 560.0, abs(p.y));
  float northNear = smoothstep(75.0, 12.0, length(p - vec2(0.0, -uTowerZ)));
  float southNear = smoothstep(85.0, 18.0, length(p - vec2(0.0, uTowerZ)));
  float shallowFactor = clamp(channelShoal * 0.55 + (northNear + southNear) * 0.42 + (vWaveHeight + 0.45) * 0.28, 0.0, 1.0);

  vec3 waterBody = mix(uWaterDeep, uWaterShallow, shallowFactor * (0.45 + 0.55 * NdotV));

  // Subtle sun-driven subsurface scattering glow through sunlit wave crests
  float backLight = pow(max(dot(V, normalize(-L + vec3(0.0, 0.38, 0.0))), 0.0001), 4.0);
  float crestHeight = clamp((vWaveHeight + hFine * 0.85) * 0.9 + 0.35, 0.0, 1.0);
  float sssStrength = (0.16 + 0.55 * backLight) * crestHeight * clamp(uWaterSunStrength * 0.35, 0.0, 0.95);
  vec3 sssTint = mix(uWaterShallow * 1.45, uWaterSunColor * 0.65 + uWaterShallow, 0.35);
  waterBody += sssTint * sssStrength * (1.0 - fresnel * 0.7);

  // ---------------------------------------------------------------------------
  // 3. Sky Gradient Reflection + Atmospheric Solar/Lunar Horizon Halo
  // ---------------------------------------------------------------------------
  vec3 R_sky = reflect(-V, N_refl);
  float reflElev = clamp(max(R_sky.y, 0.001), 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(reflElev, 0.52));

  // Broad warm glow reflected on the horizon toward the sun/moon
  float sunHorizonAlign = pow(max(dot(normalize(vec3(R_sky.x, max(R_sky.y, 0.02), R_sky.z)), L), 0.0001), 7.5);
  skyRefl += uWaterSunColor * sunHorizonAlign * (0.24 * clamp(uWaterSunStrength, 0.2, 2.6));

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.90 + 0.04, 0.0, 0.96));

  // Subtle shimmering warm reflection of the illuminated Golden Gate Bridge deck & towers at sunset/night
  float bridgeReflGate = smoothstep(0.18, 0.55, uBridgeLightsIntensity);
  if (bridgeReflGate > 0.001) {
    float spanMask = smoothstep(515.0, 445.0, abs(p.y));
    float deckBand = exp(-p.x * p.x * 0.0022) * spanMask;
    float towerGlowN = exp(-dot(p - vec2(0.0, -uTowerZ), p - vec2(0.0, -uTowerZ)) * 0.00072);
    float towerGlowS = exp(-dot(p - vec2(0.0,  uTowerZ), p - vec2(0.0,  uTowerZ)) * 0.00072);
    float waveBreakup = clamp(0.55 + dot(N_detail.xz, vec2(2.6, 1.8)) + sin(p.x * 0.19 + gradFine.y * 18.0 - uTime * 1.9) * 0.25, 0.15, 1.25);
    vec3 warmBridgeGlow = vec3(1.0, 0.44, 0.14);
    float reflStrength = (deckBand * 0.24 + (towerGlowN + towerGlowS) * 0.34) * waveBreakup;
    color += warmBridgeGlow * reflStrength * uBridgeLightsIntensity * bridgeReflGate * (0.45 + 0.55 * fresnel);
  }

  // ---------------------------------------------------------------------------
  // 4. Shimmering Sun / Moon Specular Glitter Column (HDR Bloom-Friendly)
  // ---------------------------------------------------------------------------
  vec3 H = normalize(L + V);
  float sunElevFade = smoothstep(-0.02, 0.07, L.y);
  float NdotH_broad = max(dot(N_refl, H), 0.0);
  float NdotH_detail = max(dot(N_detail, H), 0.0);

  // Broad warm sheen + mid wave-facet sparkle + tight crisp HDR diamond glint
  float specBroad = pow(max(NdotH_broad, 0.0001), 36.0) * 0.24;
  float specMid = pow(max(NdotH_detail, 0.0001), 190.0) * 0.92;
  float specTight = pow(max(NdotH_detail, 0.0001), 760.0) * 2.65;

  float specAtten = sunElevFade * uWaterSunStrength * (0.38 + 0.62 * fresnel);
  vec3 specCoreTint = mix(uWaterSunColor, vec3(1.0, 0.97, 0.91), 0.48);
  color += uWaterSunColor * (specBroad + specMid) * specAtten;
  color += specCoreTint * specTight * specAtten;

  // ---------------------------------------------------------------------------
  // 5. Foamy Tidal Surge & Wake Rings Around North (-320) & South (+320) Piers
  // ---------------------------------------------------------------------------
  float waveNoise = clamp(hFine * 2.2, -1.0, 1.0);
  float foamNorth = pierFoamField(p, vec2(0.0, -uTowerZ), vec2(13.2, 7.0), waveNoise);
  float foamSouth = pierFoamField(p, vec2(0.0,  uTowerZ), vec2(19.8, 11.4), waveNoise);

  // Very subtle wind-driven open-bay whitecap flecks on the steepest local chop crests
  float steepness = length(gradFine);
  float whitecap = smoothstep(0.245, 0.355, steepness + vWaveHeight * 0.08) * (1.0 - smoothstep(420.0, 1150.0, camDist)) * 0.28;

  float totalFoam = clamp(max(foamNorth, foamSouth) + whitecap, 0.0, 0.95);
  if (totalFoam > 0.001) {
    float skyBright = clamp(waterLuminance(uSkyHorizon) * 1.45 + waterLuminance(uSkyZenith) * 0.65, 0.06, 1.15);
    vec3 foamBase = mix(uSkyHorizon, vec3(0.95, 0.97, 1.0), 0.52) * clamp(skyBright * 0.95 + 0.12, 0.14, 1.05);
    foamBase += uWaterSunColor * (0.14 * clamp(uWaterSunStrength, 0.0, 2.4) * sunElevFade);
    color = mix(color, foamBase, totalFoam);
  }

  // ---------------------------------------------------------------------------
  // 6. Smooth Exponential Fog Matching Three.js FogExp2 + Horizon Seam Melt
  // ---------------------------------------------------------------------------
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
  float planeEdgeFade = smoothstep(2150.0, 3450.0, length(p));
  vec3 farHorizonColor = mix(uSkyHorizon, uFogColor, clamp(fogFactor * 1.25, 0.0, 1.0));

  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));
  color = mix(color, farHorizonColor, planeEdgeFade * (1.0 - clamp(fogFactor, 0.0, 1.0)));

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const _water_WAKE_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWaterY;
uniform float uHeightOffset;

varying vec2 vUv;
varying vec3 vWorldPos;

${_water_SWELL_GLSL}

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  worldPos.y = uWaterY + baySwellHeight(worldPos.xz, uTime) + uHeightOffset;
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const _water_WAKE_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uScrollSpeed;
uniform float uOpacity;
uniform float uSpread;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  // vUv.x: 0.0 at forward tip (bow/stern start) -> 1.0 at trailing tail end
  // vUv.y: 0.0..1.0 across width (0.5 is vessel centerline)
  float x = vUv.x;
  float y = (vUv.y - 0.5) * 2.0;
  float ay = abs(y);

  // Expanding Kelvin V-wake arm locus
  float armPos = 0.08 + x * uSpread;
  float armWidth = 0.055 + x * 0.145;
  float armDist = abs(ay - armPos) / max(armWidth, 0.01);
  float armMask = exp(-armDist * armDist * 2.4);

  // Secondary parallel wave crest just inside the Kelvin V arm
  float innerArmDist = abs(ay - armPos * 0.68) / max(armWidth * 0.9, 0.01);
  float innerArm = exp(-innerArmDist * innerArmDist * 2.8) * 0.52;

  // Bubbly stern propeller wash straight along centerline
  float centerWidth = 0.095 + x * 0.22;
  float centerWash = exp(-(ay * ay) / max(centerWidth * centerWidth, 0.002)) * smoothstep(0.82, 0.06, x);

  // Animated trailing foam texture scrolling smoothly aft
  float scroll = x * 24.0 - uTime * uScrollSpeed;
  float n1 = 0.5 + 0.5 * sin(scroll + ay * 13.0);
  float n2 = 0.5 + 0.5 * sin(scroll * 1.73 - ay * 19.0 + 1.2);
  float foamTex = 0.52 + 0.48 * (n1 * 0.6 + n2 * 0.4);

  // Clean fade-in at bow/stern start and smooth zero-opacity fade at tail & side edges
  float headFade = smoothstep(0.0, 0.075, x);
  float tailFade = pow(max(1.0 - x, 0.0001), 1.35);
  float edgeFade = smoothstep(1.0, 0.72, ay);

  float alpha = ((armMask + innerArm) * 0.68 + centerWash * 0.78) * foamTex * headFade * tailFade * edgeFade * uOpacity;

  // Match scene FogExp2 so distant ship wakes melt naturally into bay haze
  float camDist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
  alpha *= (1.0 - clamp(fogFactor * 0.92, 0.0, 0.92));

  if (alpha < 0.004) discard;

  vec3 col = mix(uFoamColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Samples the exact same 4 macro Gerstner vertical waves (height + world XZ slopes)
 * as the ocean vertex shader so vessels bob & rock in physical sync with the water.
 */
function _water_sampleSwell(x, z, elapsed) {
  const dist = Math.hypot(x, z);
  let fade = 1.0;
  if (dist > 1050.0) {
    const t = Math.min(Math.max((dist - 1050.0) / 1600.0, 0.0), 1.0);
    fade = 1.0 - t * t * (3.0 - 2.0 * t);
  }
  let y = 0.0;
  let dhdx = 0.0;
  let dhdz = 0.0;
  for (let i = 0; i < _water_MACRO_WAVES.length; i++) {
    const w = _water_MACRO_WAVES[i];
    const phase = (w.dx * x + w.dz * z) * w.k - elapsed * w.speed;
    const a = w.amp * fade;
    const c = Math.cos(phase);
    y += a * Math.sin(phase);
    dhdx += a * w.k * w.dx * c;
    dhdz += a * w.k * w.dz * c;
  }
  return { y, dhdx, dhdz };
}

function _water_applyColor(target, input) {
  if (input === undefined || input === null) return;
  if (input.isColor) {
    target.copy(input);
  } else {
    target.set(input);
  }
}

function _water_applySunDir(target, input) {
  if (!input) return;
  if (Array.isArray(input) && input.length >= 3) {
    target.set(input[0], input[1], input[2]);
  } else if (typeof input.x === 'number') {
    target.set(input.x, input.y, input.z);
  }
  if (target.lengthSq() > 1e-6) {
    target.normalize();
  }
}

/**
 * Extrudes a symmetric ship or sailboat hull planform along +Y.
 * Plan coordinates use +X = bow, -X = stern, ±Z = half-beam.
 */
function _water_createHullExtrusion(pointsXZ, height, yBottom) {
  const shape = new THREE.Shape();
  shape.moveTo(pointsXZ[0][0], -pointsXZ[0][1]);
  for (let i = 1; i < pointsXZ.length; i++) {
    shape.lineTo(pointsXZ[i][0], -pointsXZ[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a trailing horizontal wake plane aligned so vUv.x = 0 starts near the vessel
 * and vUv.x = 1 trails aft along local -X.
 */
function _water_createWakeMesh(length, width, startX, material, name) {
  const segX = length > 60 ? 28 : 14;
  const segZ = length > 60 ? 8 : 5;
  const geo = new THREE.PlaneGeometry(length, width, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  // Flip U so uv.x = 0 is at the forward edge (+length/2) and uv.x = 1 is at the trailing tail (-length/2)
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1.0 - uv.getX(i));
  }
  uv.needsUpdate = true;

  // Position plane so its forward edge sits at local x = startX and trails aft toward -X
  geo.translate(startX - length * 0.5, 0, 0);

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Creates a curved, wind-billowing triangular sail geometry (mainsail or jib)
 * with smooth aerodynamic camber along the chord and vertical roach.
 */
function _water_createBillowingSailGeometry(luffBottom, luffTop, clew, camberDepth, windSide = 1, roachAmount = 0.24) {
  const segU = 8; // vertical along sail height
  const segV = 7; // horizontal along chord from luff to leech
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 = foot, 1 = head
    // Luff point along mast/forestay
    const lx = luffBottom[0] + (luffTop[0] - luffBottom[0]) * u;
    const ly = luffBottom[1] + (luffTop[1] - luffBottom[1]) * u;
    const lz = luffBottom[2] + (luffTop[2] - luffBottom[2]) * u;

    // Leech point from clew up to head, with gentle aerodynamic roach curve
    const roach = Math.sin(u * Math.PI) * roachAmount;
    const tx = clew[0] + (luffTop[0] - clew[0]) * u - roach;
    const ty = clew[1] + (luffTop[1] - clew[1]) * u;
    const tz = clew[2] + (luffTop[2] - clew[2]) * u;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = luff, 1 = leech
      const px = lx + (tx - lx) * v;
      const py = ly + (ty - ly) * v;
      // Airfoil-like belly peaking around 42% aft of luff and tapering cleanly at head/foot
      const bellyV = Math.sin(Math.pow(v, 0.85) * Math.PI);
      const bellyU = Math.sin(Math.pow(u, 0.88) * Math.PI * 0.94 + 0.08);
      const pz = lz + (tz - lz) * v + windSide * camberDepth * bellyV * bellyU * (1.0 - u * 0.45);

      positions.push(px, py, pz);
      uvs.push(v, u);
    }
  }

  const rowStride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * rowStride + iv;
      const b = a + 1;
      const c = (iu + 1) * rowStride + iv;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deterministic lightweight PRNG for reproducible container stack layouts.
 */
function _water_seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a detailed procedural Golden Gate cargo / container ship (~58–68 units long).
 * Local frame: +X = Bow, -X = Stern, +Y = Up, -Z = Port (Red), +Z = Starboard (Green).
 */
function _water_buildCargoShip(spec, sharedMats, wakeMaterial) {
  const { id, length: L, beam: B, hullColor, funnelColor, seed } = spec;
  const shipGroup = new THREE.Group();
  shipGroup.name = id;
  shipGroup.rotation.order = 'YXZ';

  const halfL = L * 0.5;
  const halfB = B * 0.5;

  // Chamfered marine hull planform (+X sharp bow -> parallel mid-body -> chamfered transom stern)
  const hullPlan = [
    [halfL, 0.0],
    [halfL * 0.82, halfB * 0.58],
    [halfL * 0.54, halfB * 0.96],
    [halfL * 0.30, halfB],
    [-halfL * 0.68, halfB],
    [-halfL * 0.90, halfB * 0.82],
    [-halfL, halfB * 0.64],
    [-halfL, -halfB * 0.64],
    [-halfL * 0.90, -halfB * 0.82],
    [-halfL * 0.68, -halfB],
    [halfL * 0.30, -halfB],
    [halfL * 0.54, -halfB * 0.96],
    [halfL * 0.82, -halfB * 0.58],
  ];

  // Slightly narrower underwater boot-topping silhouette
  const lowerHullPlan = hullPlan.map(([x, z]) => [x * 0.985, z * 0.955]);

  // 1. Oxide-red underwater & waterline anti-fouling lower hull (extends below y = 0 so waves never expose bottom)
  const lowerHullGeo = _water_createHullExtrusion(lowerHullPlan, 3.65, -2.25);
  const lowerHull = new THREE.Mesh(lowerHullGeo, sharedMats.oxideRedHull);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  shipGroup.add(lowerHull);

  // 2. Dark navy / slate-charcoal main freeboard hull
  const upperHullMat = new THREE.MeshStandardMaterial({
    color: hullColor,
    roughness: 0.66,
    metalness: 0.22,
  });
  const upperHullGeo = _water_createHullExtrusion(hullPlan, 3.15, 1.32);
  const upperHull = new THREE.Mesh(upperHullGeo, upperHullMat);
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;
  shipGroup.add(upperHull);

  // 3. Crisp white deck trim / coaming rim & dark steel working deck
  const trimPlan = hullPlan.map(([x, z]) => [x * 1.006, z * 1.012]);
  const trimGeo = _water_createHullExtrusion(trimPlan, 0.42, 4.42);
  const trimMesh = new THREE.Mesh(trimGeo, sharedMats.whiteMarine);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  shipGroup.add(trimMesh);

  const deckPlan = hullPlan.map(([x, z]) => [x * 0.955, z * 0.925]);
  const deckGeo = _water_createHullExtrusion(deckPlan, 0.16, 4.74);
  const deckMesh = new THREE.Mesh(deckGeo, sharedMats.darkDeck);
  deckMesh.receiveShadow = true;
  shipGroup.add(deckMesh);

  // Elevated bow forecastle bulwark & breakwater shield
  const bowPlan = [
    [halfL * 1.01, 0.0],
    [halfL * 0.83, halfB * 0.60],
    [halfL * 0.66, halfB * 0.85],
    [halfL * 0.66, -halfB * 0.85],
    [halfL * 0.83, -halfB * 0.60],
  ];
  const bowBulwark = new THREE.Mesh(
    _water_createHullExtrusion(bowPlan, 1.15, 4.78),
    sharedMats.whiteMarine
  );
  bowBulwark.castShadow = true;
  bowBulwark.receiveShadow = true;
  shipGroup.add(bowBulwark);

  // Forward bow mast pole
  const bowMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.14, 5.2, 6),
    sharedMats.whiteMarine
  );
  bowMast.position.set(halfL * 0.88, 8.35, 0);
  shipGroup.add(bowMast);

  // 4. Multi-Tier Aft White Bridge Superstructure
  const bridgeX = -L * 0.255;
  const tiers = [
    { w: L * 0.135, h: 2.35, d: B * 0.84, y: 4.82 + 1.175, dx: 0.0 },
    { w: L * 0.118, h: 2.05, d: B * 0.78, y: 7.17 + 1.025, dx: 0.25 },
    { w: L * 0.102, h: 1.85, d: B * 0.72, y: 9.22 + 0.925, dx: 0.45 },
    { w: L * 0.092, h: 1.55, d: B * 1.06, y: 11.07 + 0.775, dx: 0.65 }, // Wide cantilevered navigation bridge wings
  ];

  const windowBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const windowTransforms = [];

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const tierMesh = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      sharedMats.whiteMarine
    );
    tierMesh.position.set(bridgeX + t.dx, t.y, 0);
    tierMesh.castShadow = true;
    tierMesh.receiveShadow = true;
    shipGroup.add(tierMesh);

    // Warm emissive cabin window ribbons on forward face & sides of each tier
    const winH = i === tiers.length - 1 ? 0.52 : 0.34;
    const winY = t.y + (i === tiers.length - 1 ? 0.16 : 0.08);
    // Forward cabin window strip (+X side of superstructure)
    windowTransforms.push({
      pos: [bridgeX + t.dx + t.w * 0.5 + 0.05, winY, 0],
      scale: [0.09, winH, t.d * (i === tiers.length - 1 ? 0.82 : 0.76)],
    });
    // Aft cabin window strip (-X side)
    if (i < tiers.length - 1) {
      windowTransforms.push({
        pos: [bridgeX + t.dx - t.w * 0.5 - 0.05, winY, 0],
        scale: [0.09, winH * 0.85, t.d * 0.62],
      });
    }
    // Port & Starboard side window strips
    for (const side of [-1, 1]) {
      windowTransforms.push({
        pos: [bridgeX + t.dx, winY, side * (t.d * 0.5 + 0.05)],
        scale: [t.w * 0.72, winH, 0.09],
      });
    }
  }

  // Batch all glowing cabin windows into 1 InstancedMesh per ship
  const winInst = new THREE.InstancedMesh(
    windowBoxGeo,
    sharedMats.cabinWindowEmissive,
    windowTransforms.length
  );
  const winDummy = new THREE.Object3D();
  for (let i = 0; i < windowTransforms.length; i++) {
    const wt = windowTransforms[i];
    winDummy.position.set(wt.pos[0], wt.pos[1], wt.pos[2]);
    winDummy.scale.set(wt.scale[0], wt.scale[1], wt.scale[2]);
    winDummy.updateMatrix();
    winInst.setMatrixAt(i, winDummy.matrix);
  }
  winInst.instanceMatrix.needsUpdate = true;
  shipGroup.add(winInst);

  // Bridge rooftop compass deck & dark glass visor
  const bridgeTopY = 12.62;
  const radarBase = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.055, 0.55, B * 0.44),
    sharedMats.whiteMarine
  );
  radarBase.position.set(bridgeX + 0.55, bridgeTopY + 0.275, 0);
  shipGroup.add(radarBase);

  // Tapered main radar mast, yardarm, and rotating scanner bar
  const mastX = bridgeX + 0.65;
  const mainMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.24, 5.2, 8),
    sharedMats.whiteMarine
  );
  mainMast.position.set(mastX, bridgeTopY + 2.9, 0);
  mainMast.castShadow = true;
  shipGroup.add(mainMast);

  const yardarm = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, B * 0.48),
    sharedMats.whiteMarine
  );
  yardarm.position.set(mastX, bridgeTopY + 4.05, 0);
  shipGroup.add(yardarm);

  const radarScanner = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 2.55),
    sharedMats.radarMetal
  );
  radarScanner.position.set(mastX + 0.35, bridgeTopY + 3.15, 0);
  shipGroup.add(radarScanner);

  // Funnel / Smokestack aft of accommodation superstructure
  const funnelMat = new THREE.MeshStandardMaterial({
    color: funnelColor,
    roughness: 0.58,
    metalness: 0.18,
  });
  const funnelX = bridgeX - L * 0.072;
  const funnelBody = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.068, 4.9, B * 0.28),
    funnelMat
  );
  funnelBody.position.set(funnelX, 11.4, 0);
  funnelBody.castShadow = true;
  shipGroup.add(funnelBody);

  const funnelCap = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.072, 0.85, B * 0.30),
    sharedMats.darkDeck
  );
  funnelCap.position.set(funnelX - 0.1, 14.2, 0);
  shipGroup.add(funnelCap);

  // 5. Stacked Multicolored Shipping Container Blocks (single InstancedMesh per ship!)
  const rand = _water_seededRand(seed);
  const containerPalette = [
    new THREE.Color(0xb6322b), // crimson
    new THREE.Color(0x225587), // cobalt
    new THREE.Color(0x1f7676), // marine teal
    new THREE.Color(0xd2912d), // ochre
    new THREE.Color(0x9a472a), // weathered rust
    new THREE.Color(0xc5cdd4), // pale freight gray
  ];

  const contLen = 6.1;
  const contWid = 1.92;
  const contHgt = 1.62;
  const gapX = 0.65;
  const gapZ = 0.22;

  const containerInstances = [];
  const forwardStart = bridgeX + L * 0.095;
  const forwardEnd = halfL * 0.62;
  const bayStride = contLen + gapX;

  // Forward container bays (gradually tapering down toward bow for authentic bridge sightline)
  let bayIdx = 0;
  for (let cx = forwardStart + contLen * 0.5; cx + contLen * 0.45 <= forwardEnd; cx += bayStride) {
    const progressToBow = (cx - forwardStart) / Math.max(forwardEnd - forwardStart, 1);
    const cols = progressToBow > 0.72 ? 3 : 4;
    const maxTiers = progressToBow > 0.72 ? 2 : progressToBow > 0.38 ? 3 : 4;

    for (let col = 0; col < cols; col++) {
      const zOff = (col - (cols - 1) * 0.5) * (contWid + gapZ);
      const stackHeight = Math.max(1, Math.min(maxTiers, Math.floor(1.7 + rand() * (maxTiers - 0.55))));
      for (let tier = 0; tier < stackHeight; tier++) {
        const yPos = 4.92 + contHgt * 0.5 + tier * (contHgt + 0.05);
        const colChoice = containerPalette[Math.floor(rand() * containerPalette.length)];
        containerInstances.push({
          pos: [cx, yPos, zOff],
          scale: [contLen, contHgt, contWid],
          color: colChoice,
        });
      }
    }
    bayIdx += 1;
  }

  // Aft container bay behind superstructure
  const aftCenterX = bridgeX - L * 0.175;
  if (aftCenterX - contLen * 0.5 > -halfL * 0.92) {
    for (let col = 0; col < 3; col++) {
      const zOff = (col - 1) * (contWid + gapZ);
      const stackHeight = 1 + Math.floor(rand() * 2);
      for (let tier = 0; tier < stackHeight; tier++) {
        const yPos = 4.92 + contHgt * 0.5 + tier * (contHgt + 0.05);
        const colChoice = containerPalette[Math.floor(rand() * containerPalette.length)];
        containerInstances.push({
          pos: [aftCenterX, yPos, zOff],
          scale: [contLen * 0.9, contHgt, contWid],
          color: colChoice,
        });
      }
    }
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const contInst = new THREE.InstancedMesh(
    unitBoxGeo,
    sharedMats.containerBase,
    containerInstances.length
  );
  contInst.castShadow = true;
  contInst.receiveShadow = true;

  const contDummy = new THREE.Object3D();
  for (let i = 0; i < containerInstances.length; i++) {
    const c = containerInstances[i];
    contDummy.position.set(c.pos[0], c.pos[1], c.pos[2]);
    contDummy.scale.set(c.scale[0], c.scale[1], c.scale[2]);
    contDummy.updateMatrix();
    contInst.setMatrixAt(i, contDummy.matrix);
    contInst.setColorAt(i, c.color);
  }
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) {
    contInst.instanceColor.needsUpdate = true;
  }
  shipGroup.add(contInst);

  // 6. Glowing Marine Navigation Lights (COLREGs: Port Red -Z, Starboard Green +Z, Masthead/Stern White)
  const navGeo = new THREE.SphereGeometry(0.32, 10, 8);

  const portLight = new THREE.Mesh(navGeo, sharedMats.navRed);
  portLight.position.set(bridgeX + 0.85, 12.15, -B * 0.55);
  shipGroup.add(portLight);

  const starboardLight = new THREE.Mesh(navGeo, sharedMats.navGreen);
  starboardLight.position.set(bridgeX + 0.85, 12.15, B * 0.55);
  shipGroup.add(starboardLight);

  const bowMastLight = new THREE.Mesh(navGeo, sharedMats.navWhite);
  bowMastLight.position.set(halfL * 0.88, 11.15, 0);
  shipGroup.add(bowMastLight);

  const topMastLight = new THREE.Mesh(navGeo, sharedMats.navWhite);
  topMastLight.position.set(mastX, bridgeTopY + 5.65, 0);
  shipGroup.add(topMastLight);

  const sternLight = new THREE.Mesh(navGeo, sharedMats.navWhite);
  sternLight.scale.setScalar(0.8);
  sternLight.position.set(-halfL + 0.35, 5.45, 0);
  shipGroup.add(sternLight);

  // 7. Animated Wave-Conforming V-Shaped Foam Wake Plane trailing aft
  const wakeMesh = _water_createWakeMesh(
    L * 2.25,
    B * 4.2,
    halfL * 0.25,
    wakeMaterial,
    `${id}_Wake`
  );
  shipGroup.add(wakeMesh);

  shipGroup.userData = {
    id,
    type: 'cargo',
    length: L,
    beam: B,
    laneZ: spec.laneZ,
    direction: spec.direction,
    speed: spec.speed,
    wrapMin: spec.wrapMin,
    wrapMax: spec.wrapMax,
    bayCount: bayIdx,
    containerCount: containerInstances.length,
    radarScanner,
  };

  return shipGroup;
}

/**
 * Builds a sleek procedural San Francisco Bay sailboat (~8.6–10.6 units long)
 * with tapered white hull, teak deck, curved billowing mainsail & jib, tiny warm cabin glow,
 * and trailing foam wake ribbon.
 */
function _water_buildSailboat(spec, sharedMats, wakeMaterial) {
  const { id, length: L, stripeColor, sailColor, windSide } = spec;
  const boatGroup = new THREE.Group();
  boatGroup.name = id;

  // Inner hull rig group tilts cleanly in pitch/roll while outer boatGroup holds yaw + XZ position
  const rigGroup = new THREE.Group();
  boatGroup.add(rigGroup);

  const halfL = L * 0.5;
  const halfB = L * 0.165;

  // Sleek tapered yacht hull planform (+X pointed bow, widest slightly aft of midship, clean transom stern)
  const hullPlan = [
    [halfL, 0.0],
    [halfL * 0.68, halfB * 0.56],
    [halfL * 0.22, halfB * 0.94],
    [-halfL * 0.24, halfB],
    [-halfL * 0.72, halfB * 0.84],
    [-halfL, halfB * 0.62],
    [-halfL, -halfB * 0.62],
    [-halfL * 0.72, -halfB * 0.84],
    [-halfL * 0.24, -halfB],
    [halfL * 0.22, -halfB * 0.94],
    [halfL * 0.68, -halfB * 0.56],
  ];

  // White fiberglass yacht hull extending safely below waterline
  const hullMesh = new THREE.Mesh(
    _water_createHullExtrusion(hullPlan, 1.72, -0.82),
    sharedMats.sailHullWhite
  );
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  rigGroup.add(hullMesh);

  // Colored hull sheer/boot stripe
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    roughness: 0.45,
    metalness: 0.12,
  });
  const stripePlan = hullPlan.map(([x, z]) => [x * 1.008, z * 1.015]);
  const stripeMesh = new THREE.Mesh(
    _water_createHullExtrusion(stripePlan, 0.22, 0.48),
    stripeMat
  );
  rigGroup.add(stripeMesh);

  // Warm inlaid teak deck
  const deckPlan = hullPlan.map(([x, z]) => [x * 0.92, z * 0.86]);
  const teakDeck = new THREE.Mesh(
    _water_createHullExtrusion(deckPlan, 0.12, 0.88),
    sharedMats.teakDeck
  );
  teakDeck.receiveShadow = true;
  rigGroup.add(teakDeck);

  // Streamlined white cabin coachroof
  const cabinLen = L * 0.34;
  const cabinWid = halfB * 1.12;
  const cabinH = 0.56;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(cabinLen, cabinH, cabinWid),
    sharedMats.sailHullWhite
  );
  cabin.position.set(-L * 0.04, 1.0 + cabinH * 0.5, 0);
  cabin.castShadow = true;
  rigGroup.add(cabin);

  // Tiny warm glowing cabin porthole / skylight strips on both sides
  const cabinGlow = new THREE.Mesh(
    new THREE.BoxGeometry(cabinLen * 0.64, 0.18, cabinWid + 0.06),
    sharedMats.sailCabinEmissive
  );
  cabinGlow.position.set(-L * 0.04, 1.0 + cabinH * 0.55, 0);
  rigGroup.add(cabinGlow);

  // Slender tapered aluminum mast & horizontal boom
  const mastX = L * 0.07;
  const mastH = L * 1.06;
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.085, mastH, 7),
    sharedMats.mastAluminum
  );
  mast.position.set(mastX, 1.0 + mastH * 0.5, 0);
  mast.castShadow = true;
  rigGroup.add(mast);

  const boomLen = L * 0.46;
  const boomY = 1.88;
  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.052, boomLen, 6),
    sharedMats.mastAluminum
  );
  boom.rotation.z = Math.PI / 2;
  boom.position.set(mastX - boomLen * 0.5, boomY, windSide * 0.18);
  rigGroup.add(boom);

  // Tiny masthead anchor light
  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 6),
    sharedMats.navWhite
  );
  mastLight.position.set(mastX, 1.0 + mastH + 0.12, 0);
  rigGroup.add(mastLight);

  // Curved billowing white mainsail & jib sail (DoubleSide)
  const sailMat = new THREE.MeshStandardMaterial({
    color: sailColor,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const mainSailGeo = _water_createBillowingSailGeometry(
    [mastX - 0.08, boomY + 0.06, 0.0],
    [mastX - 0.06, 0.92 + mastH, 0.0],
    [mastX - boomLen, boomY + 0.08, windSide * 0.36],
    L * 0.065,
    windSide,
    0.26
  );
  const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
  mainSail.castShadow = true;
  mainSail.receiveShadow = true;
  rigGroup.add(mainSail);

  const jibSailGeo = _water_createBillowingSailGeometry(
    [halfL * 0.92, 1.24, 0.0],
    [mastX + 0.14, 0.65 + mastH * 0.92, 0.0],
    [mastX + 0.44, 1.82, windSide * 0.42],
    L * 0.055,
    windSide,
    -0.06
  );
  const jibSail = new THREE.Mesh(jibSailGeo, sailMat);
  jibSail.castShadow = true;
  jibSail.receiveShadow = true;
  rigGroup.add(jibSail);

  // Soft trailing wave-conforming wake ribbon attached to outer boatGroup
  const wakeMesh = _water_createWakeMesh(
    L * 3.1,
    L * 1.15,
    halfL * 0.1,
    wakeMaterial,
    `${id}_Wake`
  );
  boatGroup.add(wakeMesh);

  boatGroup.userData = {
    id,
    type: 'sailboat',
    length: L,
    zBase: spec.zBase,
    zAmp: spec.zAmp,
    zCycles: spec.zCycles,
    zPhase: spec.zPhase,
    direction: spec.direction,
    speed: spec.speed,
    wrapMin: spec.wrapMin,
    wrapMax: spec.wrapMax,
    baseHeel: windSide * spec.baseHeel,
    bobPhase: spec.bobPhase,
    rigGroup,
  };

  return boatGroup;
}

/**
 * Creates the animated San Francisco Bay ocean surface shader, 2 passing cargo/container ships,
 * and 5 tacking sailboats with animated wakes and atmospheric synchronization.
 */
export function createBayWaterAndVessels() {
  const initialPreset = LIGHTING_PRESETS.sunset;
  const group = new THREE.Group();
  group.name = 'SanFranciscoBayWaterAndVessels';

  // ---------------------------------------------------------------------------
  // 1. ANIMATED SAN FRANCISCO BAY WATER SURFACE (Custom GLSL ShaderMaterial)
  // ---------------------------------------------------------------------------
  const initialSunDir = new THREE.Vector3(...initialPreset.sunDirection).normalize();

  const waterUniforms = {
    uTime: { value: 0.0 },
    uWaterDeep: { value: new THREE.Color(initialPreset.waterDeep) },
    uWaterShallow: { value: new THREE.Color(initialPreset.waterShallow) },
    uWaterSunColor: { value: new THREE.Color(initialPreset.waterSunColor) },
    uWaterSunStrength: { value: initialPreset.waterSunStrength },
    uSkyHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
    uSkyZenith: { value: new THREE.Color(initialPreset.skyZenith) },
    uSunDir: { value: initialSunDir },
    uFogColor: { value: new THREE.Color(initialPreset.fogColor) },
    uFogDensity: { value: initialPreset.baseFogDensity },
    uBridgeLightsIntensity: { value: initialPreset.bridgeLightsIntensity },
    uTowerZ: { value: BRIDGE_CONFIG.HALF_MAIN_SPAN },
  };

  const waterGeo = new THREE.PlaneGeometry(7200, 7200, 140, 140);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: _water_VERTEX_SHADER,
    fragmentShader: _water_FRAGMENT_SHADER,
    toneMapped: true,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'SanFranciscoBayWater';
  waterMesh.position.set(0, BRIDGE_CONFIG.WATER_Y, 0);
  waterMesh.frustumCulled = false;
  waterMesh.renderOrder = 0;
  group.add(waterMesh);

  // ---------------------------------------------------------------------------
  // 2. SHARED VESSEL & WAKE MATERIALS
  // ---------------------------------------------------------------------------
  const shipWakeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uWaterY: { value: BRIDGE_CONFIG.WATER_Y },
      uFoamColor: { value: new THREE.Color(0xece4d8) },
      uFogColor: { value: new THREE.Color(initialPreset.fogColor) },
      uFogDensity: { value: initialPreset.baseFogDensity },
      uHeightOffset: { value: 0.18 },
      uScrollSpeed: { value: 2.85 },
      uOpacity: { value: 0.64 },
      uSpread: { value: 0.72 },
    },
    vertexShader: _water_WAKE_VERTEX_SHADER,
    fragmentShader: _water_WAKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  });

  const sailboatWakeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uWaterY: { value: BRIDGE_CONFIG.WATER_Y },
      uFoamColor: { value: new THREE.Color(0xece4d8) },
      uFogColor: { value: new THREE.Color(initialPreset.fogColor) },
      uFogDensity: { value: initialPreset.baseFogDensity },
      uHeightOffset: { value: 0.14 },
      uScrollSpeed: { value: 2.15 },
      uOpacity: { value: 0.48 },
      uSpread: { value: 0.56 },
    },
    vertexShader: _water_WAKE_VERTEX_SHADER,
    fragmentShader: _water_WAKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  });

  const sharedMats = {
    oxideRedHull: new THREE.MeshStandardMaterial({
      color: 0x862b23,
      roughness: 0.74,
      metalness: 0.14,
    }),
    whiteMarine: new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      roughness: 0.52,
      metalness: 0.08,
    }),
    darkDeck: new THREE.MeshStandardMaterial({
      color: 0x353d47,
      roughness: 0.82,
      metalness: 0.22,
    }),
    radarMetal: new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.42,
      metalness: 0.48,
    }),
    containerBase: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.18,
    }),
    cabinWindowEmissive: new THREE.MeshStandardMaterial({
      color: 0xffe2a8,
      emissive: new THREE.Color(0xffb454),
      emissiveIntensity: 1.6,
      roughness: 0.22,
      metalness: 0.05,
    }),
    navRed: new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: new THREE.Color(0xff1c14),
      emissiveIntensity: 2.4,
      roughness: 0.2,
    }),
    navGreen: new THREE.MeshStandardMaterial({
      color: 0x30ff78,
      emissive: new THREE.Color(0x16ff5e),
      emissiveIntensity: 2.4,
      roughness: 0.2,
    }),
    navWhite: new THREE.MeshStandardMaterial({
      color: 0xfff8e8,
      emissive: new THREE.Color(0xfff1cc),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
    sailHullWhite: new THREE.MeshStandardMaterial({
      color: 0xf1f4f7,
      roughness: 0.36,
      metalness: 0.06,
    }),
    teakDeck: new THREE.MeshStandardMaterial({
      color: 0x9b6b3e,
      roughness: 0.78,
      metalness: 0.04,
    }),
    mastAluminum: new THREE.MeshStandardMaterial({
      color: 0xd8dee6,
      roughness: 0.38,
      metalness: 0.65,
    }),
    sailCabinEmissive: new THREE.MeshStandardMaterial({
      color: 0xffdfa2,
      emissive: new THREE.Color(0xffb85c),
      emissiveIntensity: 1.4,
      roughness: 0.28,
    }),
  };

  // ---------------------------------------------------------------------------
  // 3. 2 PROCEDURAL CARGO / CONTAINER SHIPS (Golden Gate East-West Channel)
  // ---------------------------------------------------------------------------
  const shipSpecs = [
    {
      id: 'CargoShip_Westbound',
      length: 66,
      beam: 11.0,
      laneZ: -115,
      startX: 195,
      direction: -1, // Moving West (-X) out toward the Pacific
      speed: 5.4,
      wrapMin: -950,
      wrapMax: 950,
      hullColor: 0x162436,
      funnelColor: 0xc23e2d,
      seed: 104729,
    },
    {
      id: 'CargoShip_Eastbound',
      length: 58,
      beam: 9.8,
      laneZ: 125,
      startX: -125,
      direction: 1, // Moving East (+X) into San Francisco Bay
      speed: 4.8,
      wrapMin: -950,
      wrapMax: 950,
      hullColor: 0x1d2b3a,
      funnelColor: 0x1e6f7a,
      seed: 318743,
    },
  ];

  const ships = [];
  for (let i = 0; i < shipSpecs.length; i++) {
    const spec = shipSpecs[i];
    const ship = _water_buildCargoShip(spec, sharedMats, shipWakeMat);
    ship.position.set(spec.startX, BRIDGE_CONFIG.WATER_Y, spec.laneZ);
    ship.rotation.y = spec.direction < 0 ? Math.PI : 0;
    group.add(ship);
    ships.push(ship);
  }

  // ---------------------------------------------------------------------------
  // 4. 5 PROCEDURAL SAILBOATS (Clear of Tower Piers ±320 & Ship Lanes -115/+125)
  // ---------------------------------------------------------------------------
  const sailboatSpecs = [
    {
      id: 'Sailboat_1',
      length: 10.6,
      startX: 138,
      zBase: 205,
      zAmp: 15,
      zCycles: 2,
      zPhase: 0.4,
      direction: 1,
      speed: 2.45,
      wrapMin: -720,
      wrapMax: 720,
      stripeColor: 0x1f3d66,
      sailColor: 0xf7f5ef,
      windSide: 1,
      baseHeel: 0.11,
      bobPhase: 0.0,
    },
    {
      id: 'Sailboat_2',
      length: 9.2,
      startX: 64,
      zBase: 48,
      zAmp: 14,
      zCycles: 3,
      zPhase: 1.7,
      direction: -1,
      speed: 2.15,
      wrapMin: -720,
      wrapMax: 720,
      stripeColor: 0xa82e2a,
      sailColor: 0xf4f1e8,
      windSide: -1,
      baseHeel: 0.10,
      bobPhase: 1.3,
    },
    {
      id: 'Sailboat_3',
      length: 10.0,
      startX: -158,
      zBase: -45,
      zAmp: 14,
      zCycles: 2,
      zPhase: 2.9,
      direction: 1,
      speed: 2.35,
      wrapMin: -720,
      wrapMax: 720,
      stripeColor: 0x1d5f66,
      sailColor: 0xf8f9fb,
      windSide: 1,
      baseHeel: 0.12,
      bobPhase: 2.6,
    },
    {
      id: 'Sailboat_4',
      length: 8.6,
      startX: 235,
      zBase: -198,
      zAmp: 16,
      zCycles: 2,
      zPhase: 4.1,
      direction: -1,
      speed: 2.05,
      wrapMin: -720,
      wrapMax: 720,
      stripeColor: 0x263f63,
      sailColor: 0xf5f0e4,
      windSide: -1,
      baseHeel: 0.09,
      bobPhase: 3.9,
    },
    {
      id: 'Sailboat_5',
      length: 9.6,
      startX: -245,
      zBase: 182,
      zAmp: 14,
      zCycles: 3,
      zPhase: 5.2,
      direction: 1,
      speed: 2.25,
      wrapMin: -720,
      wrapMax: 720,
      stripeColor: 0x24523f,
      sailColor: 0xf5f7f9,
      windSide: 1,
      baseHeel: 0.11,
      bobPhase: 5.1,
    },
  ];

  const sailboats = [];
  for (let i = 0; i < sailboatSpecs.length; i++) {
    const spec = sailboatSpecs[i];
    const boat = _water_buildSailboat(spec, sharedMats, sailboatWakeMat);
    const spanX = spec.wrapMax - spec.wrapMin;
    const freq = (Math.PI * 2 * spec.zCycles) / spanX;
    const z0 = spec.zBase + Math.sin(spec.startX * freq + spec.zPhase) * spec.zAmp;
    const dzdx = Math.cos(spec.startX * freq + spec.zPhase) * spec.zAmp * freq;
    const vx = spec.direction * spec.speed;
    const vz = dzdx * vx;

    boat.position.set(spec.startX, BRIDGE_CONFIG.WATER_Y, z0);
    boat.rotation.y = Math.atan2(-vz, vx);
    group.add(boat);
    sailboats.push(boat);
  }

  // ---------------------------------------------------------------------------
  // 5. ATMOSPHERE SYNCHRONIZATION & FRAME ANIMATION UPDATE
  // ---------------------------------------------------------------------------
  const _tmpFoamTint = new THREE.Color();
  const _tmpWhite = new THREE.Color(0xf4f7fb);

  function _updateLightingDrivenMaterials() {
    const lightBoost = waterUniforms.uBridgeLightsIntensity.value;
    // Cabin windows glow warmly at sunset and brightly at night, dim softly in daylight
    sharedMats.cabinWindowEmissive.emissiveIntensity = 0.25 + lightBoost * 2.15;
    sharedMats.sailCabinEmissive.emissiveIntensity = 0.18 + lightBoost * 1.95;

    // Navigation beacons stay visible in haze and sparkle crisply under bloom at dusk/night
    const navGlow = 0.85 + lightBoost * 2.35;
    sharedMats.navRed.emissiveIntensity = navGlow;
    sharedMats.navGreen.emissiveIntensity = navGlow;
    sharedMats.navWhite.emissiveIntensity = navGlow * 0.92;

    // Harmonize vessel wake foam luminance with current sky horizon & sunlight
    const horizon = waterUniforms.uSkyHorizon.value;
    const sunCol = waterUniforms.uWaterSunColor.value;
    const skyLum = horizon.r * 0.2126 + horizon.g * 0.7152 + horizon.b * 0.0722;
    const foamScale = THREE.MathUtils.clamp(skyLum * 1.35 + 0.16, 0.18, 1.02);
    _tmpFoamTint.copy(horizon).lerp(_tmpWhite, 0.58).multiplyScalar(foamScale);
    _tmpFoamTint.r += sunCol.r * 0.08 * Math.min(waterUniforms.uWaterSunStrength.value, 2.2);
    _tmpFoamTint.g += sunCol.g * 0.08 * Math.min(waterUniforms.uWaterSunStrength.value, 2.2);
    _tmpFoamTint.b += sunCol.b * 0.08 * Math.min(waterUniforms.uWaterSunStrength.value, 2.2);
    shipWakeMat.uniforms.uFoamColor.value.copy(_tmpFoamTint);
    sailboatWakeMat.uniforms.uFoamColor.value.copy(_tmpFoamTint);
    shipWakeMat.uniforms.uFogColor.value.copy(waterUniforms.uFogColor.value);
    sailboatWakeMat.uniforms.uFogColor.value.copy(waterUniforms.uFogColor.value);
    shipWakeMat.uniforms.uFogDensity.value = waterUniforms.uFogDensity.value;
    sailboatWakeMat.uniforms.uFogDensity.value = waterUniforms.uFogDensity.value;
  }

  function applyAtmosphere(params) {
    if (!params) return;

    _water_applyColor(waterUniforms.uWaterDeep.value, params.waterDeep ?? params.uWaterDeep);
    _water_applyColor(waterUniforms.uWaterShallow.value, params.waterShallow ?? params.uWaterShallow);
    _water_applyColor(waterUniforms.uWaterSunColor.value, params.waterSunColor ?? params.uWaterSunColor);
    _water_applyColor(waterUniforms.uSkyHorizon.value, params.skyHorizon ?? params.uSkyHorizon);
    _water_applyColor(waterUniforms.uSkyZenith.value, params.skyZenith ?? params.uSkyZenith);
    _water_applyColor(waterUniforms.uFogColor.value, params.fogColor ?? params.uFogColor);

    _water_applySunDir(
      waterUniforms.uSunDir.value,
      params.sunDir ?? params.uSunDir ?? params.sunDirection
    );

    const sunStrength = params.waterSunStrength ?? params.uWaterSunStrength;
    if (typeof sunStrength === 'number') {
      waterUniforms.uWaterSunStrength.value = sunStrength;
    }

    const fogDensity = params.fogDensity ?? params.uFogDensity ?? params.baseFogDensity;
    if (typeof fogDensity === 'number') {
      waterUniforms.uFogDensity.value = fogDensity;
    }

    const bridgeLights = params.bridgeLightsIntensity ?? params.uBridgeLightsIntensity;
    if (typeof bridgeLights === 'number') {
      waterUniforms.uBridgeLightsIntensity.value = bridgeLights;
    }

    _updateLightingDrivenMaterials();
  }

  // Sync initial vessel glow & foam tint to default sunset preset
  _updateLightingDrivenMaterials();

  function update(dt, elapsed) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const t = typeof elapsed === 'number' ? elapsed : waterUniforms.uTime.value + safeDt;
    waterUniforms.uTime.value = t;
    shipWakeMat.uniforms.uTime.value = t;
    sailboatWakeMat.uniforms.uTime.value = t;

    // Advance cargo ships along East-West shipping channel with smooth wrapping & dignified heavy swell motion
    for (let i = 0; i < ships.length; i++) {
      const ship = ships[i];
      const ud = ship.userData;
      const span = ud.wrapMax - ud.wrapMin;

      let nx = ship.position.x + ud.direction * ud.speed * safeDt;
      if (nx > ud.wrapMax) nx -= span;
      if (nx < ud.wrapMin) nx += span;

      const swell = _water_sampleSwell(nx, ud.laneZ, t);
      ship.position.set(nx, BRIDGE_CONFIG.WATER_Y + swell.y * 0.55, ud.laneZ);

      // Gentle large-ship pitch & roll (heavy hull inertia damps wave slope)
      const headingSign = ud.direction;
      ship.rotation.z = swell.dhdx * headingSign * 0.22 + Math.sin(t * 0.55 + i * 2.1) * 0.006;
      ship.rotation.x = -swell.dhdz * headingSign * 0.24 + Math.cos(t * 0.48 + i * 1.7) * 0.008;

      if (ud.radarScanner) {
        ud.radarScanner.rotation.y = t * (2.6 + i * 0.45);
      }
    }

    // Advance sailboats along periodic tacking paths with lively wave-synchronized bobbing, pitch & roll
    for (let i = 0; i < sailboats.length; i++) {
      const boat = sailboats[i];
      const ud = boat.userData;
      const spanX = ud.wrapMax - ud.wrapMin;
      const freq = (Math.PI * 2 * ud.zCycles) / spanX;

      let nx = boat.position.x + ud.direction * ud.speed * safeDt;
      if (nx > ud.wrapMax) nx -= spanX;
      if (nx < ud.wrapMin) nx += spanX;

      const nz = ud.zBase + Math.sin(nx * freq + ud.zPhase) * ud.zAmp;
      const dzdx = Math.cos(nx * freq + ud.zPhase) * ud.zAmp * freq;
      const vx = ud.direction * ud.speed;
      const vz = dzdx * vx;
      const yaw = Math.atan2(-vz, vx);

      const swell = _water_sampleSwell(nx, nz, t);
      const bobHeave = swell.y * 0.92 + Math.sin(t * 1.85 + ud.bobPhase) * 0.06;

      boat.position.set(nx, BRIDGE_CONFIG.WATER_Y + bobHeave, nz);
      boat.rotation.y = yaw;

      // Project world wave slope onto sailboat local forward/starboard axes for physical pitch & roll
      const fwdX = Math.cos(yaw);
      const fwdZ = -Math.sin(yaw);
      const rightX = Math.sin(yaw);
      const rightZ = Math.cos(yaw);

      const slopeFwd = swell.dhdx * fwdX + swell.dhdz * fwdZ;
      const slopeRight = swell.dhdx * rightX + swell.dhdz * rightZ;

      const rig = ud.rigGroup;
      // Local +X is bow -> pitching bow up is positive rotation around +Z
      rig.rotation.z = slopeFwd * 1.15 + Math.sin(t * 1.65 + ud.bobPhase) * 0.024;
      // Local +Z is starboard -> rolling starboard down is positive rotation around +X
      rig.rotation.x = ud.baseHeel - slopeRight * 1.05 + Math.cos(t * 1.35 + ud.bobPhase * 1.3) * 0.036;
    }
  }

  return {
    group,
    waterMesh,
    waterUniforms,
    ships,
    sailboats,
    applyAtmosphere,
    update,
  };
}
