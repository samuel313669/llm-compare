/**
 * Pure WebGL 2 (GLSL ES 3.00) shaders for the entire cinematic pipeline.
 * Includes:
 *   1. Procedural Cosmos Skybox (starfield, volumetric nebula ribbons, ringed gas giant)
 *   2. Shared Voxel Surface Shader (single & instanced, AO, distance-filtered voxel bevels, PBR-ish, HDR emissive, 6 dynamic event lights, shield/thruster bounce)
 *   3. Contoured Energy Shield Shader (instanced, Fresnel rim, chevron-hex weave, bow-to-stern deploy wave)
 *   4. Volumetric FX Shader (beams, engine plumes, pulse bolts, CIWS tracers, missile ribbons, shock rings, dust)
 *   5. Selective Bright-Pass Bloom, Separable Gaussian Blur, ACES Filmic Composite
 */

export const SKY_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vNdc;
void main() {
  vNdc = POS[gl_VertexID];
  gl_Position = vec4(POS[gl_VertexID], 0.9999, 1.0);
}
`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 fragColor;

uniform mat4 uInvViewProj;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uInteriorMix; // 0 = deep space, 1 = enclosed interior ambient backdrop

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p *= 2.06;
    a *= 0.5;
  }
  return s;
}

vec3 starLayer(vec3 dir, float scale, float threshold, float brightness) {
  vec3 p = dir * scale;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = hash31(id);
  if (h < threshold) return vec3(0.0);
  vec3 offs = vec3(hash31(id + 7.1), hash31(id + 13.7), hash31(id + 29.3)) - 0.5;
  float d = length(f - offs * 0.45);
  float core = smoothstep(0.11, 0.0, d);
  float glow = smoothstep(0.32, 0.0, d) * 0.25;
  float tint = hash31(id + 51.2);
  vec3 c = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.88, 0.72), tint);
  float twinkle = 0.86 + 0.14 * sin(uTime * (1.2 + h * 2.0) + h * 62.8);
  return c * (core * core + glow) * brightness * twinkle;
}

void main() {
  vec4 farP = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec4 nearP = uInvViewProj * vec4(vNdc, -1.0, 1.0);
  vec3 dir = normalize(farP.xyz / farP.w - nearP.xyz / nearP.w);

  // Deep velvety indigo-navy void (never milky!)
  float band = exp(-pow(abs(dir.y * 1.45 - dir.x * 0.42 + 0.08), 2.0) * 5.2);
  vec3 col = mix(vec3(0.004, 0.007, 0.016), vec3(0.012, 0.024, 0.046), band);

  // Sweeping nebula ribbons (cerulean-teal + subtle ember dust lanes)
  float n1 = fbm(dir * 3.1 + vec3(0.0, 1.4, 2.2));
  float n2 = fbm(dir * 6.2 - vec3(2.1, 0.7, 0.9) + n1 * 1.15);
  float dust = smoothstep(0.38, 0.80, n2) * band;
  float wisps = smoothstep(0.46, 0.84, fbm(dir * 4.7 + vec3(n1 * 1.8)));
  col += vec3(0.020, 0.058, 0.108) * dust * 0.88;
  col += vec3(0.010, 0.092, 0.118) * wisps * band * 0.45;
  float warmMask = smoothstep(0.50, 0.86, n1) * smoothstep(-0.2, 0.65, dir.x + dir.z * 0.4) * band;
  col += vec3(0.11, 0.052, 0.022) * warmMask * 0.42;
  float lane = smoothstep(0.40, 0.64, fbm(dir * 8.5 + vec3(4.0, -1.0, 2.0)));
  col *= 1.0 - lane * band * 0.52;

  // Multi-density crisp starfield
  col += starLayer(dir, 95.0, 0.948, 1.15);
  col += starLayer(dir, 175.0, 0.964, 0.72);
  col += starLayer(dir, 300.0, 0.979, 0.44);

  // Main key star corona
  float sunDot = dot(dir, normalize(uSunDir));
  col += vec3(1.0, 0.90, 0.72) * pow(max(sunDot, 0.0), 900.0) * 3.2;
  col += vec3(0.75, 0.84, 1.0) * pow(max(sunDot, 0.0), 54.0) * 0.16;
  col += vec3(0.95, 0.68, 0.42) * pow(max(sunDot, 0.0), 12.0) * 0.04;

  // Monumental ringed exoplanet arc positioned forward-port for dramatic cosmic scale!
  vec3 planetDir = normalize(vec3(-0.62, 0.23, 0.75));
  float pRadius = 0.21;
  float cosA = dot(dir, planetDir);
  if (cosA > 0.45) {
    // Ray vs distant sphere approximation (unit sphere centered at planetDir / pRadius)
    vec3 pc = planetDir;
    float dPerp = length(dir - pc * cosA);
    // Rings plane tilted gracefully
    vec3 ringN = normalize(vec3(0.32, 0.92, -0.22));
    float denom = dot(dir, ringN);
    float ringT = -dot(-pc, ringN) / (abs(denom) > 1e-4 ? denom : 1e-4);
    float ringHit = 0.0;
    vec3 ringCol = vec3(0.0);
    if (ringT > 0.0) {
      vec3 rp = dir * ringT - pc;
      float rr = length(rp);
      if (rr > pRadius * 1.24 && rr < pRadius * 2.15) {
        float rn = (rr - pRadius * 1.24) / (pRadius * 0.91);
        float bands = 0.55 + 0.45 * sin(rn * 58.0) * cos(rn * 19.0);
        float gap = smoothstep(0.04, 0.08, abs(rn - 0.54));
        float edge = smoothstep(0.0, 0.1, rn) * smoothstep(1.0, 0.86, rn);
        // Planet shadow on rings
        float sh = smoothstep(-0.08, 0.06, dot(rp, normalize(uSunDir)) + 0.05);
        if (length(rp - normalize(uSunDir) * dot(rp, normalize(uSunDir))) < pRadius && dot(rp, normalize(uSunDir)) < 0.0) {
          sh = 0.08;
        }
        ringHit = edge * gap * (0.28 + 0.42 * bands);
        ringCol = mix(vec3(0.38, 0.48, 0.62), vec3(0.76, 0.62, 0.46), rn * 0.65) * sh * 0.92;
      }
    }

    bool hitBackRing = (ringT > 0.0 && length(dir * ringT) > length(pc));
    if (hitBackRing && ringHit > 0.01) {
      col = mix(col, ringCol, ringHit * 0.72);
    }

    if (dPerp < pRadius) {
      float z = sqrt(max(0.0, pRadius * pRadius - dPerp * dPerp));
      vec3 n = normalize((dir * cosA - pc) + dir * z * 0.0 + normalize(dir - pc * cosA) * dPerp - pc * z / max(pRadius, 1e-4));
      // Clean sphere normal
      vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), pc));
      vec3 up = cross(pc, right);
      vec2 uv = vec2(dot(dir - pc * cosA, right), dot(dir - pc * cosA, up)) / pRadius;
      float nz = sqrt(max(0.0, 1.0 - dot(uv, uv)));
      n = normalize(right * uv.x + up * uv.y - pc * nz);

      float ndl = max(dot(n, normalize(uSunDir)), 0.0);
      float lat = uv.y + fbm(n * 4.5 + vec3(0.0, uTime * 0.002, 0.0)) * 0.16;
      float stripe = 0.5 + 0.5 * sin(lat * 20.0);
      vec3 surf = mix(vec3(0.11, 0.19, 0.28), vec3(0.36, 0.49, 0.62), stripe);
      surf = mix(surf, vec3(0.58, 0.46, 0.34), smoothstep(0.55, 0.95, sin(lat * 11.0 + 1.2)) * 0.48);
      // Warm sunlit crescent + deep cool atmosphere terminator
      float rim = pow(1.0 - nz, 3.8);
      vec3 atmo = vec3(0.24, 0.66, 0.96) * rim * (0.28 + 1.05 * smoothstep(-0.2, 0.6, ndl));
      float nightGlow = 0.025;
      col = surf * (smoothstep(-0.08, 0.38, ndl) * 1.12 + nightGlow) + atmo;
    } else {
      // Soft atmospheric halo around limb
      float limb = smoothstep(pRadius * 1.28, pRadius * 0.99, dPerp);
      float sunSide = smoothstep(-0.25, 0.85, dot(normalize(dir - pc * cosA), normalize(uSunDir)));
      col += vec3(0.18, 0.52, 0.88) * limb * limb * 0.36 * (0.18 + 0.82 * sunSide);
    }

    if (!hitBackRing && ringHit > 0.01) {
      col = mix(col, ringCol, ringHit * 0.82);
    }
  }

  // Subtle dark tint when deep inside interior chambers
  col *= mix(1.0, 0.25, uInteriorMix);
  fragColor = vec4(col, 1.0);
}
`;

export const VOXEL_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aMatId;
layout(location = 3) in float aAO;

// Optional instancing attributes (used when uUseInstancing == 1)
layout(location = 4) in vec4 aInst0;
layout(location = 5) in vec4 aInst1;
layout(location = 6) in vec4 aInst2;
layout(location = 7) in vec4 aInst3;
layout(location = 8) in vec4 aInstFx; // x=shieldGlow, y=thrusterGlow, z=chargeGlow, w=flash

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform int uUseInstancing;
uniform vec4 uObjectFx; // x=shieldGlow, y=thrusterGlow, z=chargeGlow, w=crackHeat

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vWorldNormal;
out vec3 vLocalNormal;
out float vMatId;
out float vAO;
out vec4 vFx;

void main() {
  mat4 model = (uUseInstancing == 1) ? mat4(aInst0, aInst1, aInst2, aInst3) : uModel;
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vLocalNormal = aNormal;
  vWorldNormal = normalize(mat3(model) * aNormal);
  vMatId = aMatId;
  vAO = aAO;
  vFx = (uUseInstancing == 1) ? aInstFx : uObjectFx;
  gl_Position = uViewProj * wp;
}
`;

export const VOXEL_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vWorldNormal;
in vec3 vLocalNormal;
in float vMatId;
in float vAO;
in vec4 vFx;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform float uTime;
uniform float uHazeDensity;
uniform vec3 uHazeColor;
uniform int uPassTranslucent;
uniform float uAlphaScale;
uniform float uBeamCharge;     // 0..1 charging wave along flagship bow cannon
uniform float uInteriorMode;   // 0=space, 1=hangar, 2=bridge, 3=reactor, 4=conduit

// Material LUT (28 entries)
uniform vec4 uMatBase[28];
uniform vec4 uMatProps[28];

// Up to 6 dynamic local event lights: pos.xyz + range, color.rgb + intensity
uniform vec4 uLightPos[6];
uniform vec4 uLightCol[6];
uniform int uLightCount;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  int mid = int(clamp(vMatId + 0.5, 0.0, 27.0));
  vec4 mBase = uMatBase[mid];
  vec4 mProp = uMatProps[mid];

  vec3 albedo = mBase.rgb;
  float rough = mBase.a;
  float metal = mProp.x;
  float emit = mProp.y;
  float alpha = mProp.z * uAlphaScale;
  float nAmp = mProp.w;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Per-voxel exact integer cell coordinate (for subtle panel richness & crisp micro-bevels)
  vec3 ln = vLocalNormal;
  vec3 cellPos = floor(vLocalPos - ln * 0.005);
  float cellRand = hash31(cellPos);
  albedo *= 1.0 + (cellRand - 0.5) * 2.0 * nAmp;

  // Distance-antialiased voxel grid micro-bevel!
  vec2 uv;
  if (abs(ln.x) > 0.5) uv = fract(vLocalPos.yz);
  else if (abs(ln.y) > 0.5) uv = fract(vLocalPos.xz);
  else uv = fract(vLocalPos.xy);

  vec2 fw = max(fwidth(vLocalPos.xy) + fwidth(vLocalPos.z), vec2(0.001));
  float gridScale = max(fw.x, fw.y);
  // Show crisp 1-unit seams up close, cleanly vanish before moiré/shimmering occurs!
  float seamFade = 1.0 - smoothstep(0.08, 0.42, gridScale);
  float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float seam = (1.0 - smoothstep(0.0, 0.075, edgeDist)) * seamFade;
  float bevelHigh = (1.0 - smoothstep(0.05, 0.14, edgeDist)) * smoothstep(0.0, 0.06, edgeDist) * seamFade;

  // Slightly darken recessed voxel seams for sculptural depth
  if (emit < 0.1) {
    albedo *= 1.0 - seam * (0.14 + 0.10 * (1.0 - rough));
    // Crisp bevel edge highlight for titanium & bronze armor
    albedo += vec3(0.045, 0.052, 0.062) * bevelHigh * (0.35 + metal * 0.65);
  } else {
    // Emissive voxels also keep crisp grid texture so transparent/glowing solids stay unmistakably voxel!
    emit *= 0.88 + 0.24 * (1.0 - seam * 0.55);
  }

  // Slightly larger hull armor macro panel striping on quiet surfaces
  if (mid == 1 || mid == 2 || mid == 25) {
    vec3 macroCell = floor(cellPos * 0.125);
    float macroVar = hash31(macroCell);
    albedo *= 0.94 + macroVar * 0.10;
  }

  // Baked corner AO enhanced softly
  float ao = mix(0.45, 1.0, clamp(vAO, 0.0, 1.0));
  if (uInteriorMode > 0.5) ao = mix(0.28, 1.0, clamp(vAO, 0.0, 1.0));

  // Primary directional celestial key light (soft ceramic diffuse + shaped specular)
  float ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float ndv = max(dot(N, V), 0.0);

  // Broad soft specular for matte ceramic vs sharp metallic gleam for bronze trim
  float specPow = mix(110.0, 7.0, rough * rough);
  float specNorm = (specPow + 8.0) / 25.0;
  float spec = pow(ndh, specPow) * specNorm * ndl * mix(0.05, 0.92, metal * 0.72 + (1.0 - rough) * 0.35);
  vec3 f0 = mix(vec3(0.04), albedo, metal);
  vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - ndv, 4.5);

  vec3 diff = albedo * (1.0 - metal * 0.55);
  vec3 sunLit = (diff * ndl + fresnel * spec) * uSunColor;

  // Hemisphere ambient bounce (cool cobalt top / deep slate bottom in space)
  float upMix = N.y * 0.5 + 0.5;
  vec3 hemi = mix(uAmbientGround, uAmbientSky, upMix);
  vec3 col = sunLit + diff * hemi * ao * 1.15;

  // Rim separation silhouette light (subtle cool bounce so dark sides remain readable)
  float rim = pow(1.0 - ndv, 3.2) * (0.35 + 0.65 * (1.0 - ndl));
  col += diff * vec3(0.16, 0.32, 0.52) * rim * (uInteriorMode < 0.5 ? 0.55 : 0.22);

  // Dynamic local event lights (weapon flashes, beam hotspot, reactor core, conduit waves, explosions!)
  for (int i = 0; i < 6; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uLightPos[i].xyz;
    float lRange = max(uLightPos[i].w, 1.0);
    vec3 toL = lPos - vWorldPos;
    float dist = length(toL);
    if (dist < lRange) {
      vec3 ld = toL / max(dist, 1e-3);
      float atten = 1.0 - dist / lRange;
      atten = atten * atten * (3.0 - 2.0 * atten);
      float lnd = max(dot(N, ld), 0.0);
      // Soft wrap for atmospheric bounce on interior ribs & trenches
      float wrap = max((dot(N, ld) + 0.28) / 1.28, 0.0);
      vec3 lH = normalize(ld + V);
      float lSpec = pow(max(dot(N, lH), 0.0), mix(64.0, 12.0, rough)) * lnd * (0.15 + metal * 0.65);
      col += (diff * wrap * 0.85 + fresnel * lSpec) * uLightCol[i].rgb * uLightCol[i].a * atten;
    }
  }

  // Event-driven hull bounce from shields (vFx.x) and engine surge (vFx.y)
  if (vFx.x > 0.01) {
    float shieldRim = pow(1.0 - ndv, 2.2) * 0.85 + 0.2;
    col += vec3(0.16, 0.72, 1.0) * shieldRim * vFx.x * (0.35 + diff * 0.9);
  }
  if (vFx.y > 0.01 && vLocalPos.z < -40.0) {
    float sternMask = smoothstep(-40.0, -520.0, vLocalPos.z);
    col += vec3(0.24, 0.78, 1.0) * sternMask * vFx.y * 0.35 * (0.3 + max(-N.z, 0.0));
  }

  // Asteroid molten fracture fissure glow (dark charred volcanic rock w/ organic red-orange embers — zero checkerboard!)
  if (vFx.w > 0.01 && (mid == 23 || mid == 22 || mid == 19)) {
    vec3 p3 = vLocalPos * 0.14;
    float h0 = hash31(floor(p3));
    float h1 = hash31(floor(vLocalPos * 0.34));
    float f = smoothstep(0.62, 0.92, h0 * 0.65 + h1 * 0.35);
    float heat = vFx.w * (mid == 23 ? (0.06 + f * 0.95) : f * 0.22);
    vec3 emberCol = mix(vec3(0.75, 0.16, 0.02), vec3(1.0, 0.44, 0.08), f);
    col += mix(emberCol, vec3(0.24, 0.80, 1.0), smoothstep(0.78, 1.0, vFx.w) * 0.25) * heat;
  }

  // Dynamic interior/exterior emissive pulses
  float dynamicEmit = emit;
  if (mid == 10 || mid == 11 || mid == 17) {
    float pulse = 0.85 + 0.22 * sin(vLocalPos.z * 0.032 - uTime * 3.2 + vLocalPos.y * 0.04);
    dynamicEmit *= pulse;
    if (uBeamCharge > 0.01 && vLocalPos.z > 140.0) {
      float zNorm = clamp((vLocalPos.z - 140.0) / 360.0, 0.0, 1.0);
      float wave = smoothstep(0.0, 0.25, uBeamCharge * 1.35 - zNorm);
      dynamicEmit *= 1.0 + wave * 2.2;
    }
    if (uInteriorMode > 2.5 && uInteriorMode < 3.5) {
      dynamicEmit *= 0.72 + 0.38 * (0.5 + 0.5 * sin(uTime * 2.4 + length(vLocalPos.xz) * 0.06 - vLocalPos.y * 0.03));
    }
  } else if (mid == 12 || mid == 13 || mid == 18) {
    float pulse = 0.88 + 0.20 * sin(vLocalPos.z * 0.06 + uTime * 2.5);
    dynamicEmit *= pulse;
    if (uInteriorMode > 2.5 && uInteriorMode < 3.5) {
      dynamicEmit *= 0.70 + 0.38 * (0.5 + 0.5 * cos(uTime * 2.8 + vLocalPos.y * 0.05));
    }
  } else if (mid == 9 && vFx.y > 0.01) {
    col += vec3(0.22, 0.76, 1.0) * vFx.y * 1.05;
  }

  col += albedo * dynamicEmit * (0.78 + 0.28 * (vFx.z));

  // Subtle depth cue haze (kept crisp so dark interiors & space silhouettes never wash out!)
  float camDist = length(uCamPos - vWorldPos);
  float haze = 1.0 - exp(-camDist * uHazeDensity);
  col = mix(col, uHazeColor, clamp(haze, 0.0, uInteriorMode > 0.5 ? 0.36 : 0.28));

  fragColor = vec4(col, alpha);
}
`;

export const SHIELD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aInst0;
layout(location = 3) in vec4 aInst1;
layout(location = 4) in vec4 aInst2;
layout(location = 5) in vec4 aInst3;
layout(location = 6) in vec4 aShieldFx; // x=deploy(0..1), y=opacity(0..1), z=lengthScale, w=phase

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vLocalPos;
out vec4 vShieldFx;

void main() {
  mat4 model = mat4(aInst0, aInst1, aInst2, aInst3);
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(model) * aNormal);
  vLocalPos = aPos;
  vShieldFx = aShieldFx;
  gl_Position = uViewProj * wp;
}
`;

export const SHIELD_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vLocalPos;
in vec4 vShieldFx;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform float uTime;

// Crisp subtle hexagonal/chevron energy lattice echoing fleet design language
float hexGrid(vec2 p) {
  p *= vec2(1.0, 1.1547);
  vec2 f = fract(p) - 0.5;
  vec2 g = fract(p + 0.5) - 0.5;
  vec2 r = (dot(f, f) < dot(g, g)) ? f : g;
  float d = max(abs(r.x) * 1.15 + abs(r.y) * 0.5, abs(r.y));
  return smoothstep(0.43, 0.492, d);
}

void main() {
  float deploy = vShieldFx.x;
  float alphaMul = vShieldFx.y;
  float phase = vShieldFx.w;
  if (alphaMul <= 0.005 || deploy <= 0.005) discard;

  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = abs(dot(N, V));

  float zNorm = clamp(vLocalPos.z * 0.5 + 0.5, 0.0, 1.0);
  float frontPos = 1.0 - deploy * 1.25;
  float revealed = smoothstep(frontPos - 0.08, frontPos + 0.09, zNorm);
  if (revealed <= 0.005) discard;
  float deployBand = exp(-pow((zNorm - frontPos) * 14.0, 2.0)) * step(deploy, 0.99);

  float angle = atan(vLocalPos.x, vLocalPos.y);
  vec2 uv = vec2(angle * 4.4, vLocalPos.z * 8.5 - uTime * 0.45 + phase);
  float grid = hexGrid(uv);
  float flow = 0.55 + 0.45 * sin(vLocalPos.z * 16.0 - uTime * 2.8 + phase * 6.28);
  float chevronRipple = 0.5 + 0.5 * sin((vLocalPos.z - abs(vLocalPos.x) * 0.45) * 20.0 - uTime * 3.4 + phase * 3.1);

  float fresnel = pow(1.0 - ndv, 3.3);
  float edgeGlow = pow(1.0 - ndv, 6.2);

  vec3 colBase = mix(vec3(0.06, 0.48, 0.96), vec3(0.24, 0.88, 1.0), fresnel * 0.65 + chevronRipple * 0.35);
  vec3 colHot = vec3(0.62, 0.96, 1.0);

  // Ultra-clear center so every voxel detail shines cleanly inside translucent energy shells!
  float intensity = (0.02 + fresnel * 0.42 + grid * (0.09 + 0.24 * fresnel) * flow + edgeGlow * 0.82 + deployBand * 1.15) * revealed * alphaMul;
  vec3 col = mix(colBase, colHot, clamp(deployBand * 0.72 + edgeGlow * 0.45, 0.0, 1.0)) * intensity;
  col += vec3(1.0, 0.62, 0.20) * deployBand * 0.22 * alphaMul;

  fragColor = vec4(col, clamp(intensity, 0.0, 1.0));
}
`;

export const FX_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aColor; // rgb = HDR color, a = opacity

uniform mat4 uViewProj;

out vec2 vUv;
out vec4 vColor;

void main() {
  vUv = aUv;
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const FX_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColor;
out vec4 fragColor;

void main() {
  // Soft radial falloff for sprites when uv.x >= 0 & uv.y >= 0; beam/plume ribbons encode profile via uv
  float d = length(vUv * 2.0 - 1.0);
  float soft = max(0.0, 1.0 - d);
  float falloff = soft * soft;
  vec3 col = vColor.rgb * vColor.a * falloff;
  fragColor = vec4(col, vColor.a * falloff);
}
`;

// Dedicated ribbon/beam shader where u = along length (0..1), v = across width (0..1)
export const BEAM_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColor;
out vec4 fragColor;

uniform float uTime;

void main() {
  float across = abs(vUv.y * 2.0 - 1.0); // 0 = center core, 1 = edge
  float core = pow(max(0.0, 1.0 - across), 5.0);
  float sheath = pow(max(0.0, 1.0 - across), 1.65);
  float along = vUv.x;
  float endFade = smoothstep(0.0, 0.05, along) * smoothstep(1.0, 0.90, along);
  // Travelling energy ripples inside beam / plume
  float flow = 0.72 + 0.28 * sin(along * 34.0 - uTime * 24.0);
  float helical = 0.75 + 0.25 * sin(along * 18.0 - uTime * 16.0 + vUv.y * 9.0);
  vec3 col = mix(vColor.rgb * sheath * helical, vec3(1.0, 0.98, 1.0) * (1.55 * vColor.a) + vColor.rgb * 0.8, core * flow);
  float alpha = (sheath * 0.62 + core * 1.15) * endFade * vColor.a;
  fragColor = vec4(col * endFade * vColor.a, clamp(alpha, 0.0, 1.0));
}
`;

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uThreshold;
uniform float uIsPseudoHDR;

vec3 decode(vec3 c) {
  return uIsPseudoHDR > 0.5 ? (c * c * 4.5) : c;
}

void main() {
  vec3 c = decode(texture(uTex, vUv).rgb);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.45;
  float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, luma - uThreshold) / max(luma, 1e-4);
  // Clamp extreme white hotspots gently so colored energy halos stay lush!
  vec3 outC = min(c * max(contrib, 0.0), vec3(6.0));
  fragColor = vec4(outC, 1.0);
}
`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDir; // texelSize * direction

void main() {
  // 9-tap separable Gaussian kernel
  vec3 s = texture(uTex, vUv).rgb * 0.227027;
  s += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  s += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  s += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  s += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(s, 1.0);
}
`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uTime;
uniform float uIsPseudoHDR;

vec3 decode(vec3 c) {
  return uIsPseudoHDR > 0.5 ? (c * c * 4.5) : c;
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 hdr = decode(texture(uScene, vUv).rgb);
  vec3 b1 = texture(uBloom1, vUv).rgb;
  vec3 b2 = texture(uBloom2, vUv).rgb;
  vec3 col = hdr + (b1 * 0.65 + b2 * 0.55) * uBloomStrength;

  // Cinematic subtle contrast & ACES tone curve
  col *= uExposure;
  col = acesFilm(col);

  // Subtle edge vignette drawing eye to fleet silhouette / interior depth
  vec2 centered = vUv * 2.0 - 1.0;
  float vig = 1.0 - dot(centered * vec2(0.75, 0.85), centered * vec2(0.75, 0.85)) * 0.16;
  col *= clamp(vig, 0.72, 1.0);

  // Linear -> sRGB
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Very subtle anti-banding dither grain on smooth dark cosmos gradients
  float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 71.3) - 0.5) * 0.008;
  col = clamp(col + grain, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;
