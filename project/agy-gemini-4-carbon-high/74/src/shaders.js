// GLSL ES 3.00 Shaders for WebGL 2 Real-Time Voxel Armada Renderer
// Includes:
// 1. Procedural Cosmic Skybox (multi-density anti-aliased stars, astral nebula, primary celestial limb)
// 2. Unified 1x1x1 Voxel Opaque & Translucent Material Shader (discrete voxel grain, fwidth bevel, metallic edge highlight, 16 dynamic event lights)
// 3. Translucent Fleet Energy Shield Shader (bow-to-stern unfold wave, Fresnel rim, chevron flow & ripples)
// 4. Volumetric Media Shader (thruster plumes, sustained main beam, pulse bolts, CIWS tracers, shock rings & flashes)
// 5. Missile Contrail 3D Ribbon Shader
// 6. GPU-Wrapped Space Parallax Dust & Light-Reactive Mote Shader
// 7. HDR Soft-Knee Bloom & Hue-Preserving Filmic Tonemap Shaders

// ---------------------------------------------------------------------------
// 1. Fullscreen Post / Sky Vertex Shader
// ---------------------------------------------------------------------------
export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. Cosmic Skybox Fragment Shader
// ---------------------------------------------------------------------------
export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3 uSunDir;
uniform float uTime;
out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.04 + vec3(13.1, 7.7, 5.3);
    a *= 0.5;
  }
  return v;
}

// Flicker-free 3D grid star layer
vec3 starLayer(vec3 dir, float scale, float densityThresh, float sizeBase) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 f = fract(p) - 0.5;
  vec3 rnd = hash33(cell);
  if (rnd.x < densityThresh) return vec3(0.0);
  vec3 offset = (rnd - 0.5) * 0.58;
  float d = length(f - offset);
  float r = sizeBase * (0.65 + 0.7 * rnd.y);
  float core = smoothstep(r, r * 0.12, d);
  vec3 tint = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.88, 0.72), rnd.z);
  float lum = mix(0.25, 1.45, pow(rnd.y, 2.2));
  return tint * core * lum;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(
    uCamForward +
    uCamRight * (ndc.x * uAspect * uTanHalfFov) +
    uCamUp * (ndc.y * uTanHalfFov)
  );

  // Deep cosmic void base
  vec3 col = vec3(0.008, 0.014, 0.028);

  // Sweeping tilted galactic nebula band & dark dust rifts
  float bandPlane = dot(dir, normalize(vec3(0.38, 0.76, -0.52)));
  float bandMask = exp(-bandPlane * bandPlane * 5.2);
  float n1 = fbm(dir * 3.2 + vec3(2.1, -1.4, 4.7));
  float n2 = fbm(dir * 7.5 - vec3(4.2, 3.1, 1.9));
  float darkRift = smoothstep(0.36, 0.64, n2);

  vec3 tealNeb = vec3(0.025, 0.11, 0.19) * smoothstep(0.32, 0.82, n1) * (0.35 + 0.85 * bandMask);
  vec3 warmNeb = vec3(0.11, 0.055, 0.045) * smoothstep(0.45, 0.88, n2) * bandMask * 0.75;
  col += (tealNeb + warmNeb) * mix(0.28, 1.0, darkRift);

  // Multi-density stars (denser inside galactic band, anti-aliased)
  float starThresh1 = mix(0.92, 0.76, bandMask);
  float starThresh2 = mix(0.965, 0.88, bandMask);
  col += starLayer(dir, 95.0, starThresh2, 0.13) * 1.15;
  col += starLayer(dir, 185.0, starThresh1, 0.16) * 0.72;

  // Grand Celestial Planet Crescent Arc & Primary Key-Light Star off Port-Forward!
  vec3 planetDir = normalize(uSunDir + vec3(0.24, -0.20, 0.12));
  float cosPlanet = dot(dir, planetDir);
  float planetCosRad = 0.958; // ~16.6 deg radius monumental celestial body
  if (cosPlanet > planetCosRad) {
    // Intersect unit sphere of celestial planet for crisp curved illuminated limb!
    float sinR = sqrt(1.0 - planetCosRad * planetCosRad);
    vec3 upP = normalize(cross(planetDir, vec3(0.0, 1.0, 0.1)));
    vec3 rightP = cross(upP, planetDir);
    float px = dot(dir, rightP) / sinR;
    float py = dot(dir, upP) / sinR;
    float r2 = px * px + py * py;
    if (r2 <= 1.0) {
      float pz = sqrt(max(0.0, 1.0 - r2));
      vec3 pNorm = normalize(px * rightP + py * upP - pz * planetDir);
      vec3 toStar = normalize(uSunDir - planetDir * 0.55);
      float ndl = max(0.0, dot(pNorm, toStar));
      float limb = pow(1.0 - pz, 2.4);
      float bands = fbm(pNorm * 8.0 + vec3(0.0, py * 4.0, 0.0));
      vec3 surf = mix(vec3(0.08, 0.14, 0.22), vec3(0.75, 0.68, 0.58), smoothstep(0.25, 0.8, bands));
      vec3 planetCol = surf * pow(ndl, 0.85) * 0.95 + vec3(0.18, 0.52, 0.78) * limb * smoothstep(-0.1, 0.5, ndl);
      float edgeAA = smoothstep(1.0, 0.985, r2);
      col = mix(col, planetCol, edgeAA);
    }
  } else {
    // Soft atmospheric limb glow around planet arc
    float atmo = exp(-(planetCosRad - cosPlanet) * 160.0);
    col += vec3(0.10, 0.28, 0.45) * atmo * 0.42;
  }

  // Primary Key-Light Star / Distant Sun Glow along uSunDir
  float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
  col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 1400.0) * 3.2;
  col += vec3(0.95, 0.74, 0.48) * pow(sunDot, 90.0) * 0.42;
  col += vec3(0.22, 0.45, 0.68) * pow(sunDot, 12.0) * 0.14;

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Unified 1x1x1 Voxel Opaque & Translucent Material Shader
// ---------------------------------------------------------------------------
export const VOXEL_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aMat;
layout(location = 3) in float aAoGroup;

// Optional instanced attributes (locations 4..8)
layout(location = 4) in vec4 iModel0;
layout(location = 5) in vec4 iModel1;
layout(location = 6) in vec4 iModel2;
layout(location = 7) in vec4 iModel3;
layout(location = 8) in vec4 iExtra;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform vec4 uExtra;
uniform int uInstanced;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vLocalPos;
out vec3 vLocalNormal;
flat out int vMatId;
flat out int vGroup;
out float vAo;
out vec4 vExtra;

void main() {
  mat4 M = (uInstanced == 1)
    ? mat4(iModel0, iModel1, iModel2, iModel3)
    : uModel;
  vec4 ext = (uInstanced == 1) ? iExtra : uExtra;

  vec4 wp = M * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(M) * aNormal);
  vLocalPos = aPos;
  vLocalNormal = aNormal;

  vMatId = int(aMat + 0.5);
  int grp = int(floor(aAoGroup / 8.0 + 0.0001));
  vGroup = grp;
  vAo = aAoGroup - float(grp) * 8.0;
  vExtra = ext;

  gl_Position = uViewProj * wp;
}
`;

export const VOXEL_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vLocalPos;
in vec3 vLocalNormal;
flat in int vMatId;
flat in int vGroup;
in float vAo;
in vec4 vExtra;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform float uTime;
uniform float uBeamChargeSegs;
uniform int uIsGlassPass;

uniform int uLightCount;
uniform vec4 uLightPosRad[16];
uniform vec3 uLightColor[16];

out vec4 fragColor;

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Exact 1x1x1 Voxel Cell Coordinates & Distance-Filtered Micro-Bevel (anti-aliased via fwidth!)
  vec3 an = abs(vLocalNormal);
  vec2 uvVox;
  if (an.x > 0.5) {
    uvVox = vLocalPos.zy;
  } else if (an.y > 0.5) {
    uvVox = vLocalPos.xz;
  } else {
    uvVox = vLocalPos.xy;
  }

  vec3 voxCell = floor(vLocalPos - vLocalNormal * 0.25 + vec3(0.001));
  float cellRand = hash13(voxCell);

  vec2 f = fract(uvVox);
  vec2 edgeDist = min(f, 1.0 - f);
  float minEdge = min(edgeDist.x, edgeDist.y);
  vec2 fw = fwidth(uvVox);
  float filterWidth = max(max(fw.x, fw.y), 0.002);
  // Fade per-voxel grid bevel smoothly at medium/far distance to eliminate aliasing/moiré!
  float closeLod = 1.0 - smoothstep(0.16, 0.65, filterWidth);
  float voxelSeam = (1.0 - smoothstep(0.02, 0.07 + filterWidth * 0.75, minEdge)) * closeLod;
  float voxelRidge = smoothstep(0.04, 0.14, minEdge) * (1.0 - smoothstep(0.14, 0.28, minEdge)) * closeLod;

  // --- Material Palette Lookup ---
  vec3 albedo = vec3(0.75, 0.79, 0.84);
  float roughness = 0.45;
  float metallic = 0.18;
  float rimSharpness = 0.45;
  vec3 emissive = vec3(0.0);

  if (vMatId == 1) {
    // MAT.HULL_LIGHT: Warm Titanium-Ivory Ceramic Primary Armor (宽而柔和的反光 + 锐利金属边缘高光)
    albedo = vec3(0.77, 0.80, 0.84) * (0.97 + 0.06 * cellRand * closeLod);
    roughness = 0.44;
    metallic = 0.22;
    rimSharpness = 0.72;
  } else if (vMatId == 2) {
    // MAT.HULL_MID: Cool Slate Stepped Overlap Armor
    albedo = vec3(0.42, 0.49, 0.58) * (0.96 + 0.08 * cellRand * closeLod);
    roughness = 0.40;
    metallic = 0.30;
    rimSharpness = 0.78;
  } else if (vMatId == 3) {
    // MAT.DARK_STRUCT: Deep Obsidian Basalt Trench / Rib (深色构件吸收更多光)
    albedo = vec3(0.065, 0.082, 0.11) * (0.94 + 0.10 * cellRand * closeLod);
    roughness = 0.76;
    metallic = 0.12;
    rimSharpness = 0.22;
  } else if (vMatId == 4) {
    // MAT.DARK_MECH: Heavy Gunmetal Mechanical Frame / Turret Barrel
    albedo = vec3(0.15, 0.185, 0.235) * (0.95 + 0.09 * cellRand * closeLod);
    roughness = 0.36;
    metallic = 0.48;
    rimSharpness = 0.85;
  } else if (vMatId == 5) {
    // MAT.BRONZE_TRIM: Anodized Bronze-Ochre Accent Collar
    albedo = vec3(0.58, 0.44, 0.29) * (0.96 + 0.08 * cellRand * closeLod);
    roughness = 0.30;
    metallic = 0.68;
    rimSharpness = 1.05;
  } else if (vMatId == 6 || vMatId == 7 || vMatId == 8) {
    // Emissive Voxel Blocks (保持 1x1x1 体素颗粒感!)
    vec3 baseEmit = (vMatId == 6)
      ? vec3(0.12, 1.35, 1.85)   // Astral Cyan
      : (vMatId == 7)
      ? vec3(1.95, 0.98, 0.18)   // Solar Amber
      : vec3(1.35, 2.45, 2.85);  // White-Cyan Plasma Throat / Core

    float level = 1.0;
    if (vGroup >= 1 && vGroup <= 6) {
      // Main Beam Cannon sequential charge segments 1..6!
      float segF = float(vGroup);
      level = 0.08 + 2.35 * smoothstep(segF - 0.95, segF - 0.05, uBeamChargeSegs);
    } else if (vGroup == 7) {
      // Engine thruster inner plasma throat
      level = 0.45 + 1.95 * vExtra.z;
    } else if (vGroup == 8) {
      // Weapon muzzle / missile launch indicator
      level = max(0.35, vExtra.x);
    } else if (vGroup == 9) {
      // Interior flowing energy vein / core breathing
      float wave = 0.72 + 0.38 * sin(uTime * 3.8 - (vLocalPos.y + vLocalPos.z) * 0.055);
      level = wave * max(0.5, vExtra.x);
    } else {
      level = max(0.65, vExtra.x * 0.9);
    }

    float voxGrain = (0.86 + 0.28 * cellRand) * (1.0 - 0.28 * voxelSeam);
    emissive = baseEmit * level * voxGrain;
    albedo = baseEmit * 0.15;
    roughness = 0.35;
  } else if (vMatId == 9) {
    // MAT.ROCK_OUTER: Cosmic Silicate-Basalt Asteroid Strata
    albedo = vec3(0.34, 0.31, 0.29) * (0.88 + 0.24 * cellRand * (0.4 + 0.6 * closeLod));
    roughness = 0.84;
    metallic = 0.04;
    rimSharpness = 0.14;
  } else if (vMatId == 10) {
    // MAT.ROCK_DARK: Deep Fissure & Dark Mineral Band
    albedo = vec3(0.14, 0.145, 0.165) * (0.88 + 0.22 * cellRand);
    roughness = 0.88;
    metallic = 0.05;
    rimSharpness = 0.12;
  } else if (vMatId == 11) {
    // MAT.ROCK_FRACTURE: Newly Cleaved Inner Voxel Face (heats & cools via vExtra.w!)
    float heat = clamp(vExtra.w, 0.0, 1.5);
    albedo = mix(vec3(0.20, 0.19, 0.21), vec3(0.45, 0.24, 0.14), clamp(heat, 0.0, 1.0));
    albedo *= (0.86 + 0.26 * cellRand);
    roughness = 0.72;
    rimSharpness = 0.2;
    float crackVein = smoothstep(0.25, 0.85, cellRand);
    vec3 emberCol = mix(vec3(1.6, 0.42, 0.06), vec3(2.8, 2.2, 1.3), smoothstep(0.35, 1.0, heat));
    emissive = emberCol * pow(heat, 1.35) * (0.55 + 0.75 * crackVein) * (1.0 - 0.22 * voxelSeam);
  }

  // Translucent Voxel Crystal Glass Pass (vMatId == 12)
  if (uIsGlassPass == 1) {
    float fres = pow(1.0 - max(0.0, dot(N, V)), 2.5);
    vec3 H = normalize(L + V);
    float spec = pow(max(0.0, dot(N, H)), 64.0) * uSunIntensity;
    float gridLine = voxelSeam * 0.55 + 0.12;
    vec3 glassCol = vec3(0.14, 0.68, 0.92) * (0.45 + 0.75 * fres + 0.35 * cellRand * closeLod)
                  + vec3(0.35, 1.15, 1.45) * gridLine
                  + vec3(1.0, 0.96, 0.9) * spec * 0.85;
    float alpha = clamp(0.26 + 0.38 * fres + 0.25 * voxelSeam, 0.18, 0.78);
    fragColor = vec4(glassCol, alpha);
    return;
  }

  // Subtle voxel seam darkening & bevel ridge highlight
  float seamOcc = 1.0 - 0.16 * voxelSeam;
  float ao = clamp(vAo, 0.25, 1.1) * seamOcc;

  // --- Celestial Directional Key Light + Cool Astral Shadow Hemisphere ---
  float ndl = max(0.0, dot(N, L));
  vec3 sunColor = vec3(1.06, 0.97, 0.86) * uSunIntensity;

  // Broad soft surface reflection + crisp metallic bevel rim highlight
  vec3 H = normalize(L + V);
  float ndh = max(0.0, dot(N, H));
  float specBroad = pow(ndh, mix(52.0, 10.0, roughness)) * mix(0.12, 0.55, 1.0 - roughness);
  // Sharp metallic edge highlight catching grazing key light & voxel corner bevels!
  float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
  float cornerEdge = clamp((1.0 - vAo) * 0.85 + voxelRidge * 1.35 + fresnel * 0.65, 0.0, 1.5);
  float sharpEdgeSpec = pow(ndh, 96.0) * rimSharpness * (0.45 + 0.9 * cornerEdge);

  vec3 specTint = mix(vec3(1.0), albedo * 1.35, metallic);
  vec3 directLight = (albedo * (1.0 - metallic * 0.45) + specTint * (specBroad + sharpEdgeSpec)) * sunColor * ndl;

  // Hemisphere ambient fill (cool astral blue-teal in shadow + subtle warm bounce from sunlit side)
  float hemi = 0.5 + 0.5 * N.y;
  float backFill = max(0.0, dot(N, -L)) * 0.35;
  vec3 amb = uAmbientColor * mix(0.72, 1.28, hemi) + vec3(0.03, 0.065, 0.105) * backFill;
  // Built-in subtle cyan structural cavity glow inside deep trenches (low vAo on ships)
  float trenchGlow = (vMatId <= 5) ? smoothstep(0.68, 0.40, vAo) * 0.055 : 0.0;
  vec3 lit = directLight * mix(0.55, 1.0, ao) + albedo * amb * ao + vec3(0.08, 0.42, 0.62) * trenchGlow;

  // Shield Expansion Wave Soft Bounce Reflection onto Hull! (展开亮波映亮附近壳层)
  if (vExtra.y > 0.005 && vMatId <= 5) {
    float shieldCatch = (0.35 + 0.65 * fresnel) * vExtra.y;
    lit += albedo * vec3(0.18, 0.82, 1.15) * shieldCatch * 0.65;
  }

  // --- Up to 16 Dynamic Event Point Lights (Thrusters, Beams, Impacts, Hologram, Reactor Core, Corridor) ---
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec4 lpr = uLightPosRad[i];
    vec3 toL = lpr.xyz - vWorldPos;
    float dist = length(toL);
    if (dist < lpr.w) {
      vec3 lDir = toL / max(dist, 0.001);
      float att = 1.0 - (dist / lpr.w);
      att = att * att;
      float pNdl = max(0.0, dot(N, lDir)) * 0.85 + 0.15; // slight wrap for big volumetric sources
      vec3 pH = normalize(lDir + V);
      float pSpec = pow(max(0.0, dot(N, pH)), mix(40.0, 12.0, roughness)) * (0.25 + 0.5 * rimSharpness);
      lit += (albedo * pNdl + specTint * pSpec * max(0.0, dot(N, lDir))) * uLightColor[i] * att * mix(0.45, 1.0, ao);
    }
  }

  lit += emissive;
  fragColor = vec4(lit, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Translucent Full-Fleet Energy Shield Shader
// ---------------------------------------------------------------------------
export const SHIELD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv; // x = uNorm [-1 stern .. +1 bow], y = angle [0..1]

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uWaveU;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;

void main() {
  // Early in unfold (uWaveU near +1), shield starts snug near hull and expands outward!
  float expand = mix(0.84, 1.0, smoothstep(1.15, 0.15, uWaveU));
  vec3 pos = aPos * expand;
  vec4 wp = uModel * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  gl_Position = uViewProj * wp;
}
`;

export const SHIELD_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;

uniform vec3 uCameraPos;
uniform float uTime;
uniform float uOpacity;
uniform float uWaveU;

out vec4 fragColor;

void main() {
  float uNorm = vUv.x; // -1 stern .. +1 bow
  // Clip regions behind the bow-to-stern unfold wave front
  float activeMask = smoothstep(uWaveU - 0.10, uWaveU + 0.04, uNorm);
  if (activeMask <= 0.002) discard;

  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCameraPos - vWorldPos);

  // Grazing-angle Fresnel: thin & clear front-on so hull stays crisp inside, rich glow at contours!
  float ndv = abs(dot(N, V));
  float fresnel = pow(1.0 - ndv, 2.55);

  // Bright sweeping activation wave crest gliding from bow to stern
  float waveCrest = exp(-abs(uNorm - uWaveU) * 11.0);

  // Flowing dual-prong chevron energy ribs & expanding harmonic ripples echoing fleet design language
  float angSym = abs(fract(vUv.y + 0.25) - 0.5) * 2.0;
  float chevron = sin((uNorm * 9.0 + angSym * 5.0 - uTime * 2.4) * 3.14159);
  float ribLine = smoothstep(0.72, 0.98, chevron);

  float ripple1 = sin((uNorm * 14.0 - uTime * 4.2) * 3.14159 + sin(vUv.y * 18.8495) * 1.5);
  float rippleBand = smoothstep(0.65, 0.98, ripple1) * 0.45;

  // Fine hexagonal-like cross lattice shimmer
  float latA = abs(sin((uNorm * 22.0 + vUv.y * 16.0) * 3.14159));
  float latB = abs(sin((uNorm * 22.0 - vUv.y * 16.0) * 3.14159));
  float lattice = smoothstep(0.92, 0.995, max(latA, latB)) * 0.32;

  float energy = fresnel * 1.15 + (ribLine * 0.42 + rippleBand + lattice) * (0.20 + 0.80 * fresnel) + waveCrest * 1.9;
  float alpha = clamp(energy * uOpacity * activeMask, 0.0, 0.92);
  // Keep front center ultra-transparent
  alpha *= mix(0.24, 1.0, clamp(fresnel * 1.35 + waveCrest, 0.0, 1.0));

  vec3 baseCyan = vec3(0.10, 0.88, 1.35);
  vec3 crestWhite = vec3(0.85, 1.85, 2.25);
  vec3 col = mix(baseCyan, crestWhite, clamp(waveCrest * 0.85 + ribLine * 0.25, 0.0, 1.0)) * (0.7 + energy * 0.65);

  fragColor = vec4(col * alpha, alpha);
}
`;

// ---------------------------------------------------------------------------
// 5. Continuous Volumetric Media Shader (Plumes, Main Beam, Bolts, Tracers, Orbs & Flashes)
//    Rendered via dynamic instanced camera-aligned oriented quads / discs!
// ---------------------------------------------------------------------------
export const EFFECT_VS = `#version 300 es
precision highp float;

// Base quad corner in [-1..+1] x [0..1]
layout(location = 0) in vec2 aQuad;

// Per-instance attributes:
// iStartRad: xyz = startPos (or center for billboard), w = radius
// iEndMode:  xyz = endPos (or axisDir * length), w = packed mode (0=plume, 1=mainBeam, 2=bolt, 3=radialFlash, 4=amberPlume, 5=amberTracer, 6=amberFlash)
// iParams:   x = intensity, y = coreRatio, z = animTime, w = seed
layout(location = 1) in vec4 iStartRad;
layout(location = 2) in vec4 iEndMode;
layout(location = 3) in vec4 iParams;

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vUv;
flat out int vMode;
out vec4 vParams;

void main() {
  int mode = int(iEndMode.w + 0.5);
  vMode = mode;
  vParams = iParams;

  vec3 startP = iStartRad.xyz;
  float rad = iStartRad.w;
  vec3 worldPos;

  if (mode == 3 || mode == 6) {
    // Camera-facing radial billboard (muzzle charge orb, shock ring, explosion flash)
    vec2 corner = vec2(aQuad.x, aQuad.y * 2.0 - 1.0);
    vUv = corner;
    worldPos = startP + (uCamRight * corner.x + uCamUp * corner.y) * rad;
  } else {
    // Camera-aligned axial beam / thruster plume / bolt quad spanning startP -> endP
    vec3 endP = iEndMode.xyz;
    vec3 axis = endP - startP;
    float len = max(length(axis), 0.001);
    vec3 dir = axis / len;
    vec3 mid = (startP + endP) * 0.5;
    vec3 toCam = normalize(uCameraPos - mid);
    vec3 side = cross(dir, toCam);
    float sLen = length(side);
    side = (sLen < 1e-4) ? uCamRight : (side / sLen);

    vUv = vec2(aQuad.x, aQuad.y); // x in [-1..1] across width, y in [0..1] along length
    vec3 spine = mix(startP, endP, aQuad.y);
    worldPos = spine + side * (aQuad.x * rad);
  }

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

export const EFFECT_FS = `#version 300 es
precision highp float;

in vec2 vUv;
flat in int vMode;
in vec4 vParams;

out vec4 fragColor;

void main() {
  float intensity = vParams.x;
  float tAnim = vParams.z;

  if (vMode == 0 || vMode == 4) {
    // Engine Thruster Plume (0 = Astral Cyan Starship Drive, 4 = Solar Amber Missile Drive)
    float u = vUv.y; // 0 at nozzle throat -> 1 at plume tip
    float x = abs(vUv.x);

    // Plume tapers along length and flares slightly right outside throat
    float envWidth = mix(0.92, 0.08, pow(u, 0.78)) * (1.0 + 0.15 * sin(u * 3.14159));
    float normX = x / max(envWidth, 0.02);
    if (normX > 1.25) discard;

    // Animated longitudinal plasma filaments & edge wisps
    float fil1 = sin(vUv.x * 16.0 - tAnim * 24.0 + u * 18.0);
    float fil2 = cos(vUv.x * 29.0 + tAnim * 31.0 - u * 26.0);
    float stream = 0.84 + 0.16 * fil1 + 0.10 * fil2;

    float core = exp(-normX * normX * 8.5) * (1.0 - smoothstep(0.0, 0.72, u));
    float halo = exp(-normX * normX * 2.2) * (1.0 - smoothstep(0.15, 1.0, u)) * stream;

    vec3 innerCol = (vMode == 0) ? vec3(1.4, 2.5, 2.9) : vec3(2.8, 2.2, 1.2);
    vec3 outerCol = (vMode == 0) ? vec3(0.08, 0.85, 1.75) : vec3(1.9, 0.65, 0.10);

    vec3 col = (innerCol * core * 1.45 + outerCol * halo * 1.05) * intensity;
    float a = clamp((core + halo * 0.65) * intensity, 0.0, 1.0);
    fragColor = vec4(col, a * 0.35);
    return;
  }

  if (vMode == 1) {
    // Flagship Sustained Main Energy Beam (central bright core + outer aura + flowing striations & pulse!)
    float u = vUv.y;
    float x = abs(vUv.x);

    float pulseWave = 1.0 + 0.12 * sin(u * 34.0 - tAnim * 38.0);
    float nx = x / pulseWave;
    float core = exp(-nx * nx * 18.0);
    float mid = exp(-nx * nx * 4.5);
    float aura = exp(-nx * nx * 1.6);

    // High-speed helical striations flowing along beam direction
    float stria = 0.78 + 0.28 * sin(vUv.x * 22.0 + u * 65.0 - tAnim * 52.0);
    float endSoft = smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.96, 1.0, u));

    vec3 col = (vec3(1.8, 2.8, 3.1) * core * 1.6
              + vec3(0.20, 1.55, 2.25) * mid * stria
              + vec3(0.05, 0.55, 1.15) * aura) * intensity * endSoft;
    fragColor = vec4(col, clamp((core + mid * 0.4) * endSoft, 0.0, 1.0) * 0.35);
    return;
  }

  if (vMode == 2 || vMode == 5) {
    // Mode 2: Flagship Pulse Energy Bolt (bright head + thin halo + tapered short tail)
    // Mode 5: Close-Guard Rapid CIWS Spaced Tracer Stream
    float u = vUv.y; // 0 = tail, 1 = leading head
    float x = abs(vUv.x);

    if (vMode == 2) {
      float taper = smoothstep(0.0, 0.85, u);
      float headDist = length(vec2(x * 1.4, (u - 0.84) * 2.8));
      float headCore = exp(-headDist * headDist * 7.0);
      float tailGlow = exp(-x * x * 6.5) * taper * (1.0 - smoothstep(0.84, 1.0, u));
      vec3 col = (vec3(1.6, 2.6, 3.0) * headCore * 1.5 + vec3(0.14, 1.15, 1.95) * (tailGlow + headCore * 0.6)) * intensity;
      fragColor = vec4(col, clamp(headCore + tailGlow * 0.5, 0.0, 1.0) * 0.3);
    } else {
      // Spaced multi-round burst along the tracer segment!
      float burstSlots = smoothstep(0.15, 0.65, sin(u * 18.8495));
      float core = exp(-x * x * 16.0) * burstSlots * smoothstep(0.0, 0.25, u);
      float halo = exp(-x * x * 3.5) * (0.35 + 0.65 * burstSlots) * smoothstep(0.0, 0.2, u);
      vec3 col = (vec3(2.8, 2.3, 1.3) * core * 1.3 + vec3(2.0, 0.85, 0.16) * halo) * intensity;
      fragColor = vec4(col, clamp(core * 0.5, 0.0, 1.0) * 0.25);
    }
    return;
  }

  // Mode 3 (Cyan-White Charge/Launch/Impact Flash) & Mode 6 (Solar Amber Missile/CIWS Detonation Flash)
  float r = length(vUv);
  if (r > 1.0) discard;
  float core = exp(-r * r * 11.0);
  float glow = exp(-r * r * 2.8);
  // Expanding shockwave ring!
  float ringR = clamp(vParams.y, 0.25, 0.88);
  float ring = exp(-pow((r - ringR) * 10.0, 2.0)) * 0.85;

  vec3 cCore = (vMode == 3) ? vec3(1.7, 2.7, 3.0) : vec3(2.9, 2.3, 1.4);
  vec3 cGlow = (vMode == 3) ? vec3(0.12, 1.15, 1.95) : vec3(2.1, 0.72, 0.14);
  vec3 col = (cCore * core * 1.45 + cGlow * (glow * 0.95 + ring)) * intensity;
  fragColor = vec4(col, clamp((core + glow * 0.4) * intensity, 0.0, 1.0) * 0.3);
}
`;

// ---------------------------------------------------------------------------
// 6. Vanguard Missile Persistent Contrail 3D Ribbon Shader
// ---------------------------------------------------------------------------
export const RIBBON_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aTangent;
layout(location = 2) in vec3 aSideAlphaWidth; // x = side (-1..+1), y = alpha, z = halfWidth

uniform mat4 uViewProj;
uniform vec3 uCameraPos;

out vec2 vUv;
out float vAlpha;

void main() {
  vec3 toCam = normalize(uCameraPos - aPos);
  vec3 right = cross(normalize(aTangent), toCam);
  float rl = length(right);
  right = (rl < 1e-4) ? vec3(1.0, 0.0, 0.0) : (right / rl);

  vec3 wp = aPos + right * (aSideAlphaWidth.x * aSideAlphaWidth.z);
  vUv = vec2(aSideAlphaWidth.x, aSideAlphaWidth.y);
  vAlpha = aSideAlphaWidth.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const RIBBON_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in float vAlpha;
out vec4 fragColor;

void main() {
  float x = abs(vUv.x);
  float profile = exp(-x * x * 3.2) * (1.0 - x * 0.65);
  float a = clamp(profile * vAlpha, 0.0, 0.85);
  if (a < 0.004) discard;
  // Warm amber core near fresh exhaust fading to smoky astral blue-grey in lingering trail
  vec3 warmExhaust = vec3(1.35, 0.78, 0.34);
  vec3 coolSmoke = vec3(0.26, 0.38, 0.52);
  vec3 col = mix(coolSmoke, warmExhaust, clamp(vAlpha * 1.15, 0.0, 1.0));
  fragColor = vec4(col * a, a * 0.55);
}
`;

// ---------------------------------------------------------------------------
// 7. GPU-Wrapped Space Parallax Dust & Light-Reactive Motes Shader
// ---------------------------------------------------------------------------
export const DUST_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner; // [-1..1]^2
layout(location = 1) in vec4 iSeed;   // xyz = base pos (z in [0..1600)), w = lumSize

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTravelS;
uniform float uBoost;

uniform int uLightCount;
uniform vec4 uLightPosRad[16];
uniform vec3 uLightColor[16];

out vec2 vUv;
out vec3 vCol;

void main() {
  // Wrap seamlessly in Z across [-1400 .. +1800] using two-tile or 3200-box modulo (divisor of 4800!)
  // Wait: 1600.0 divides L_CYCLE = 4800.0 EXACTLY (4800 / 1600 = 3)!
  float zWrapped = mod(iSeed.z - uTravelS, 1600.0) - 650.0;
  vec3 p = vec3(iSeed.x, iSeed.y, zWrapped);

  float camDist = length(p - uCameraPos);
  // Base ambient space mote luminosity + dynamic illumination from nearby thrusters, beams & impacts!
  vec3 col = vec3(0.16, 0.28, 0.42) * iSeed.w;
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec4 lpr = uLightPosRad[i];
    float d = length(lpr.xyz - p);
    if (d < lpr.w * 1.25) {
      float att = 1.0 - d / (lpr.w * 1.25);
      col += uLightColor[i] * (att * att * 0.85);
    }
  }

  // Distance fade so distant dust doesn't clutter stars and near-camera motes stay soft
  float distFade = smoothstep(8.0, 45.0, camDist) * (1.0 - smoothstep(900.0, 1450.0, camDist));
  vCol = col * distFade;
  vUv = aCorner;

  float size = (0.75 + 0.9 * iSeed.w) * (1.0 + 0.35 * uBoost);
  // Slight Z motion streak during warp acceleration!
  vec3 offset = uCamRight * (aCorner.x * size) + (uCamUp + vec3(0.0, 0.0, -uBoost * 2.6)) * (aCorner.y * size);
  gl_Position = uViewProj * vec4(p + offset, 1.0);
}
`;

export const DUST_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec3 vCol;
out vec4 fragColor;

void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float mask = exp(-r2 * 3.8);
  fragColor = vec4(vCol * mask, mask * 0.35);
}
`;

// ---------------------------------------------------------------------------
// 8. HDR Soft-Knee Bloom & Hue-Preserving Filmic Tonemap Shaders
// ---------------------------------------------------------------------------
export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uHdrTex;
out vec4 fragColor;

void main() {
  vec3 c = texture(uHdrTex, vUv).rgb;
  float br = max(max(c.r, c.g), c.b);
  // Soft knee threshold around 0.95 preserving colored glow transitions
  float knee = 0.55;
  float soft = clamp(br - 0.92 + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - 0.92) / max(br, 1e-4);
  fragColor = vec4(c * contrib, 1.0);
}
`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelStep;
out vec4 fragColor;

void main() {
  // 9-tap separable Gaussian blur using bilinear hardware offsets (5 texture fetches!)
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  vec2 off1 = uTexelStep * 1.384615;
  vec2 off2 = uTexelStep * 3.230769;
  sum += texture(uTex, vUv + off1).rgb * 0.316216;
  sum += texture(uTex, vUv - off1).rgb * 0.316216;
  sum += texture(uTex, vUv + off2).rgb * 0.070270;
  sum += texture(uTex, vUv - off2).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
out vec4 fragColor;

// Hue-preserving filmic curve: preserves rich cyan & amber color gradients around intense cores!
vec3 filmicCurve(vec3 x) {
  const float a = 2.42;
  const float b = 0.03;
  const float c = 2.38;
  const float d = 0.58;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 scene = texture(uSceneTex, vUv).rgb;
  vec3 bloom = texture(uBloomTex, vUv).rgb;
  vec3 hdr = scene + bloom * 0.30;

  // Hue-preserving crosstalk: keep chroma saturation in halos while allowing extreme peak cores to go white-hot
  float peak = max(max(hdr.r, hdr.g), hdr.b);
  vec3 normHue = hdr / max(peak, 1e-4);
  float mappedPeak = (peak * (2.42 * peak + 0.03)) / (peak * (2.38 * peak + 0.58) + 0.14);
  vec3 perChannel = filmicCurve(hdr);
  vec3 hueKept = normHue * clamp(mappedPeak, 0.0, 1.0);
  // Blend so outer/mid glow keeps vivid hue while intense core smoothly desaturates to luminous white
  vec3 mapped = mix(hueKept, perChannel, smoothstep(0.65, 2.8, peak));

  // Subtle cinematic vignette that never darkens center readability
  vec2 centered = vUv * 2.0 - 1.0;
  float vig = 1.0 - 0.14 * dot(centered, centered);
  mapped *= vig;

  // Linear to sRGB
  mapped = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(mapped, 1.0);
}
`;
