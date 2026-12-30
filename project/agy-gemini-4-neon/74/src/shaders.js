// WebGL 2 (GLSL ES 3.00) Shader Suite:
//  - Procedural Cosmic Skybox (multi-magnitude stars, layered nebula strata, key star, ringed celestial limb)
//  - Unified PBR Voxel Shader (static & instanced, distance-filtered 1.0-unit micro-bevel,
//    up to 16 dynamic event point lights, molten fracture cleavage glow, weapon charge wave, shield bounce)
//  - Translucent Voxel Crystal / Hologram Shader (exact 1.0-unit voxel grid)
//  - Volumetric Thruster Plume & Spinal Beam Shader
//  - Conformal Translucent Energy Shield Shader (Fresnel + hex/chevron weave + deployment sweep wave)
//  - Additive / Volumetric VFX Sprite & Curved Trail Ribbon Shaders
//  - Multi-Pass HDR Selective Bloom + ACES Filmic Composite Shader

export const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.9999, 1.0);
}
`;

// ============================================================================
// 1. COSMIC SKYBOX (Deep Void + Multi-Strata Nebula + Multi-Scale Stars + Celestial Limb)
// ============================================================================
export const SKYBOX_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3 uSunDir;
uniform float uTime;

float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p.zxy, p.yxz + 19.19);
  return fract(p.x * p.y * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p, p.yxz + 19.19);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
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
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * noise3(p);
    p = p * 2.08 + vec3(13.1, -7.4, 5.2);
    a *= 0.5;
  }
  return v * 1.12;
}

vec3 starLayer(vec3 dir, float scale, float density, float brightness) {
  vec3 p = dir * scale;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  vec3 rnd = hash33(id);
  if (rnd.x > density) return vec3(0.0);
  vec3 off = (rnd - 0.5) * 0.65;
  float d = length(f - off);
  float core = exp(-d * d * 42.0);
  float halo = exp(-d * 10.5) * 0.22;
  // Realistic stellar color temperature (blue-white -> white -> pale gold -> warm amber)
  vec3 col = mix(vec3(0.68, 0.84, 1.0), vec3(1.0, 0.96, 0.90), smoothstep(0.0, 0.65, rnd.y));
  col = mix(col, vec3(1.0, 0.74, 0.48), smoothstep(0.72, 1.0, rnd.y));
  float mag = pow(rnd.z, 2.2) * brightness;
  return col * (core + halo) * mag;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(
    uCamForward +
    uCamRight * (ndc.x * uAspect * uTanHalfFov) +
    uCamUp * (ndc.y * uTanHalfFov)
  );

  // Base deep cosmic obsidian-indigo void (high contrast so ceramic warships & neon glow pop!)
  vec3 col = mix(vec3(0.003, 0.006, 0.016), vec3(0.009, 0.016, 0.036), clamp(dir.y * 0.5 + 0.5, 0.0, 1.0));

  // Sweeping galactic plane coordinate (tilted diagonally across the fleet horizon)
  vec3 galUp = normalize(vec3(-0.36, 0.82, 0.44));
  float galLat = dot(dir, galUp);
  float band = exp(-galLat * galLat * 5.8);

  // Layered volumetric nebula strata (rich deep sapphire-teal + copper-amber filaments + dark dust rifts)
  vec3 q = dir * 2.5;
  float n1 = fbm(q + vec3(1.2, 0.4, -0.7));
  float n2 = fbm(q * 2.1 + vec3(n1 * 1.4, -n1 * 1.1, 2.3));
  float dustLane = smoothstep(0.44, 0.65, fbm(dir * 4.4 + vec3(0.0, 2.1, -1.5)));

  vec3 nebTeal   = vec3(0.024, 0.11, 0.21) * pow(n1, 1.75) * (0.35 + 1.25 * band);
  vec3 nebIndigo = vec3(0.032, 0.045, 0.14) * pow(n2, 1.55) * (0.45 + 0.85 * band);
  vec3 nebCopper = vec3(0.20, 0.085, 0.052) * pow(clamp(n2 * 1.18 - 0.38, 0.0, 1.0), 2.2) * band;
  vec3 nebula = (nebTeal + nebIndigo + nebCopper) * (1.0 - dustLane * 0.72);
  col += nebula * 0.78;

  // Multi-scale crisp starfield (clustered gently toward galactic band)
  float bandBoost = 0.68 + 0.75 * band;
  col += starLayer(dir, 155.0, 0.14, 1.25) * bandBoost;
  col += starLayer(dir, 300.0, 0.10, 0.75) * bandBoost;
  col += starLayer(dir, 76.0,  0.050, 2.25);

  // Monumental Distant Gas-Giant Horizon Limb sweeping majestically across lower-starboard deep space
  // (Kept off the central combat axis so asteroids & weapons read sharply against dark starfield!)
  vec3 planetDir = normalize(vec3(-0.68, -0.52, 0.51));
  float pDot = dot(dir, planetDir);
  float planetCos = 0.905; // ~25 deg giant sweeping planetary arc!
  if (pDot > planetCos) {
    float sinT = sqrt(max(0.0, 1.0 - pDot * pDot));
    float sinR = sqrt(max(1e-5, 1.0 - planetCos * planetCos));
    float rFrac = clamp(sinT / sinR, 0.0, 1.0);
    vec3 tangent = normalize(dir - planetDir * pDot);
    vec3 pNorm = normalize(-planetDir * sqrt(max(0.0, 1.0 - rFrac * rFrac)) + tangent * rFrac);

    float ndl = dot(pNorm, uSunDir);
    float day = smoothstep(-0.10, 0.48, ndl);
    float limb = pow(1.0 - sqrt(max(0.0, 1.0 - rFrac * rFrac)), 2.8);

    // Subtle atmospheric cloud bands
    float lat = dot(pNorm, normalize(vec3(0.28, 0.90, -0.32)));
    float bands = 0.5 + 0.5 * sin(lat * 32.0 + fbm(pNorm * 4.5) * 3.2);
    vec3 atmBase = mix(vec3(0.06, 0.12, 0.22), vec3(0.22, 0.28, 0.38), bands);
    atmBase = mix(atmBase, vec3(0.36, 0.22, 0.16), smoothstep(0.64, 0.92, bands) * 0.42);

    vec3 pCol = atmBase * (day * 0.52 + 0.008);
    // Razor-crisp cerulean sunlit atmospheric crescent rim
    vec3 rimCol = vec3(0.28, 0.72, 1.0) * limb * smoothstep(-0.20, 0.52, ndl) * 1.15;
    float edgeSoft = smoothstep(planetCos, planetCos + 0.0012, pDot);
    col = mix(col, pCol + rimCol, edgeSoft);
  } else {
    float haloDist = max(0.0, planetCos - pDot);
    float halo = exp(-haloDist * 140.0) * smoothstep(-0.22, 0.7, dot(normalize(dir - planetDir * pDot), uSunDir));
    col += vec3(0.14, 0.44, 0.76) * halo * 0.38;
  }

  // Primary Key Star (warm-white solar brilliance + subtle horizontal flare)
  float sunDot = max(0.0, dot(dir, uSunDir));
  float sunDisk = smoothstep(0.99945, 0.99985, sunDot);
  float sunGlow = pow(sunDot, 220.0) * 1.5 + pow(sunDot, 28.0) * 0.24 + pow(sunDot, 6.0) * 0.045;
  col += vec3(1.0, 0.93, 0.82) * (sunDisk * 5.5 + sunGlow);
  vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir));
  vec3 sunUp = cross(uSunDir, sunRight);
  float sx = abs(dot(dir, sunRight));
  float sy = abs(dot(dir, sunUp));
  if (sunDot > 0.7) {
    float streak = exp(-sy * 130.0) * exp(-sx * 9.0) * pow(sunDot, 8.0);
    col += vec3(0.58, 0.84, 1.0) * streak * 0.75;
  }

  fragColor = vec4(col, 1.0);
}
`;

// ============================================================================
// 2. UNIFIED PBR VOXEL SHADER (Static & Instanced variants)
// ============================================================================
export function makeVoxelVert(instanced) {
  return `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aMat;
${instanced ? `
layout(location = 4) in vec4 aInst0;
layout(location = 5) in vec4 aInst1;
layout(location = 6) in vec4 aInst2;
layout(location = 7) in vec4 aInst3;
layout(location = 8) in vec4 aInstEffect;
` : `
uniform mat4 uModel;
uniform vec4 uEffect;
`}

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec3 vLocalNormal;
out vec4 vColor;
out vec4 vMat;
out vec4 vEffect;

void main() {
  ${instanced ? `
  mat4 M = mat4(aInst0, aInst1, aInst2, aInst3);
  vEffect = aInstEffect;
  ` : `
  mat4 M = uModel;
  vEffect = uEffect;
  `}
  vec4 wp = M * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vLocalNormal = aNormal;
  // Normal matrix (handles rigid rotations & uniform scales cleanly)
  vNormal = normalize(mat3(M) * aNormal);
  vColor = aColor;
  vMat = aMat;
  gl_Position = uViewProj * wp;
}
`;
}

export const VOXEL_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vLocalNormal;
in vec4 vColor;
in vec4 vMat;
in vec4 vEffect;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform float uTime;
uniform float uInteriorMode; // 0 = exterior space, 1 = interior hall
uniform float uFogDensity;
uniform vec3 uFogColor;

uniform int uLightCount;
uniform vec4 uLightPos[16];   // xyz = pos, w = radius
uniform vec4 uLightColor[16]; // rgb = color, w = intensity

float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p.zxy, p.yxz + 19.19);
  return fract(p.x * p.y * p.z);
}

// Compact GGX microfacet specular term
vec3 evalPBR(vec3 N, vec3 V, vec3 L, vec3 lightCol, vec3 albedo, float rough, float metal) {
  float ndl = max(dot(N, L), 0.0);
  if (ndl <= 0.0001) return vec3(0.0);
  vec3 H = normalize(V + L);
  float ndh = max(dot(N, H), 0.0);
  float ndv = max(dot(N, V), 0.001);
  float hdv = max(dot(H, V), 0.0);

  float a = max(0.06, rough * rough);
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159265 * denom * denom + 1e-5);

  vec3 F0 = mix(vec3(0.045), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - hdv, 5.0);

  float k = (rough + 1.0);
  k = (k * k) * 0.125;
  float G = (ndv / (ndv * (1.0 - k) + k)) * (ndl / (ndl * (1.0 - k) + k));

  vec3 spec = (D * G * F) / (4.0 * ndv * ndl + 1e-4);
  vec3 kD = (1.0 - F) * (1.0 - metal);
  return (kD * albedo / 3.14159265 + spec) * lightCol * ndl;
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float camDist = length(uCamPos - vWorldPos);

  vec3 albedo = vColor.rgb;
  float ao = vColor.a;
  float rough = vMat.x;
  float metal = vMat.y;
  float emissive = vMat.z;
  int flag = int(vMat.w + 0.5);

  // === Distance-Filtered Exact 1.0-Unit Voxel Micro-Bevel & Subtle Block Grain ===
  // Keeps every 1.0-unit voxel clearly readable up close while eliminating distant moire/aliasing!
  vec3 sampleP = vLocalPos - vLocalNormal * 0.015;
  vec3 voxelCell = floor(sampleP);
  vec3 cellFrac = fract(sampleP);
  // Measure voxel projected screen footprint using tangent derivatives
  vec3 fw = fwidth(sampleP);
  float pxFootprint = length(fw - vLocalNormal * dot(fw, vLocalNormal));
  float detailFade = 1.0 - smoothstep(0.18, 0.78, pxFootprint);

  // Extract 2D sub-voxel coordinates tangent to this face
  vec3 absN = abs(vLocalNormal);
  vec2 uvCell = (absN.x > 0.5) ? cellFrac.yz : ((absN.y > 0.5) ? cellFrac.xz : cellFrac.xy);
  float edgeDist = min(min(uvCell.x, 1.0 - uvCell.x), min(uvCell.y, 1.0 - uvCell.y));
  float groove = smoothstep(0.0, 0.075, edgeDist);
  float bevelLip = smoothstep(0.05, 0.12, edgeDist) * (1.0 - smoothstep(0.12, 0.22, edgeDist));

  // Subtle deterministic per-voxel tonal variation so large quiet plates still feel built from blocks
  float vRand = hash31(voxelCell + vec3(vEffect.w * 17.0));
  if (emissive < 0.1) {
    albedo *= 1.0 + (vRand - 0.5) * 0.065 * detailFade;
    albedo *= mix(1.0, 0.91 + 0.09 * groove + 0.025 * bevelLip, detailFade);
    rough = clamp(rough + (1.0 - groove) * 0.08 * detailFade, 0.12, 0.96);
  }

  // === Primary Directional Light + Hemisphere Cosmic / Architectural Ambient ===
  vec3 color = vec3(0.0);
  // Key Starlight (strong exterior, subtle viewport spill inside)
  color += evalPBR(N, V, uSunDir, uSunColor, albedo, rough, metal) * mix(1.0, 0.45 + 0.55 * ao, 0.4);

  // Soft opposite celestial rim fill so dark backsides still reveal sculpted voxel silhouettes!
  vec3 fillDir = normalize(vec3(-uSunDir.x * 0.85, -0.32, -uSunDir.z * 0.75));
  vec3 fillCol = mix(vec3(0.14, 0.22, 0.38), vec3(0.07, 0.12, 0.20), uInteriorMode);
  color += evalPBR(N, V, fillDir, fillCol, albedo, rough, metal) * ao;

  // Hemisphere Ambient modulated cleanly by baked geometric voxel AO
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambLight = mix(uAmbGround, uAmbSky, hemi);
  // Metallic surfaces reflect stronger tinted environment along grazing angles
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 envSpec = mix(vec3(0.04), albedo, metal) * (0.28 + 0.72 * fresnel) * ambLight * (1.15 - rough * 0.75);
  color += (albedo * (1.0 - metal * 0.65) * ambLight + envSpec) * ao;

  // === Up to 16 Dynamic Event & Interior Point Lights ===
  for (int i = 0; i < 16; i++) {
    if (i >= uLightCount) break;
    vec3 toL = uLightPos[i].xyz - vWorldPos;
    float d2 = dot(toL, toL);
    float rad = uLightPos[i].w;
    if (d2 >= rad * rad) continue;
    float dist = sqrt(max(d2, 1.0));
    float normD = dist / rad;
    float att = pow(clamp(1.0 - normD * normD, 0.0, 1.0), 2.0) / (1.0 + d2 * 0.00045);
    vec3 L = toL / dist;
    vec3 lCol = uLightColor[i].rgb * uLightColor[i].w * att;
    color += evalPBR(N, V, L, lCol, albedo, rough, metal) * (0.45 + 0.55 * ao);
  }

  // === Emissive & Event-Modulated Solid Voxel Channels ===
  vec3 emitCol = vec3(0.0);
  if (emissive > 0.01) {
    float eScale = emissive;
    if (flag == 2) {
      // Weapon charging slots: sequential ignition wave along local +Z from breech (240) to muzzle (520)
      float charge = vEffect.z; // 0 = idle, 0..1 = wave traveling forward, >1 = full fire pulse
      float zNorm = clamp((vLocalPos.z - 220.0) / 310.0, 0.0, 1.0);
      float wave = smoothstep(zNorm - 0.14, zNorm + 0.04, charge);
      float firePulse = 1.0 + 0.25 * sin(uTime * 28.0 - vLocalPos.z * 0.06) * smoothstep(0.95, 1.15, charge);
      eScale = mix(0.65, 6.2 * firePulse, wave);
      albedo = mix(albedo, vec3(0.88, 0.99, 1.0), wave * 0.55);
    } else if (flag == 3) {
      // Engine nozzle inner plasma core: steady breathing in cruise, blazing surge on acceleration!
      float surge = vEffect.x;
      float thPulse = 0.92 + 0.08 * sin(uTime * 5.2 + vEffect.w * 6.28);
      eScale = emissive * thPulse * (1.0 + surge * 1.45);
      albedo = mix(albedo, vec3(0.88, 0.98, 1.0), clamp(surge * 0.55, 0.0, 0.75));
    } else if (flag == 4) {
      // Interior breathing reactor plasma & conduit pulse flow
      float breath = 0.78 + 0.34 * sin(uTime * 2.4 - vLocalPos.y * 0.045 - vLocalPos.z * 0.035);
      float ripple = 0.85 + 0.30 * sin(uTime * 5.8 - vLocalPos.z * 0.09 + vLocalPos.y * 0.08);
      eScale = emissive * breath * ripple;
    }
    emitCol = albedo * eScale;
  }

  // Flag == 1: Asteroid Internal Cleaved Fracture Faces (Sculpted Incandescent Molten Cooling!)
  if (flag == 1) {
    float heat = clamp(vEffect.y, 0.0, 1.0);
    if (heat > 0.005) {
      float patchNoise = 0.45 + 0.55 * hash31(voxelCell * 0.65 + vec3(3.1, 7.2, 1.9));
      float h = clamp(heat * (0.58 + 0.62 * patchNoise), 0.0, 1.0);
      // Rich crimson -> fiery molten orange -> warm gold core modulated by voxel AO so steps read sharply!
      vec3 ember = mix(vec3(0.55, 0.06, 0.01), vec3(0.98, 0.36, 0.04), smoothstep(0.10, 0.62, h));
      ember = mix(ember, vec3(1.0, 0.80, 0.38), smoothstep(0.62, 1.0, h));
      float facetShade = 0.62 + 0.38 * ao;
      emitCol += ember * pow(h, 1.45) * 2.55 * facetShade;
    }
  }

  // Active Fleet Energy Shield Bounce Sheen on Hull Surfaces (vEffect.x > 0 when flag != 3)
  if (flag == 0 && uInteriorMode < 0.5 && vEffect.x > 0.01) {
    float shBounce = clamp(vEffect.x, 0.0, 1.2);
    float scanWave = 0.65 + 0.35 * sin(vLocalPos.z * 0.025 - uTime * 4.2);
    vec3 shLight = vec3(0.22, 0.82, 1.0) * (0.14 + 0.42 * fresnel) * shBounce * scanWave;
    color += shLight * (0.45 + 0.55 * albedo) * (0.5 + 0.5 * ao);
  }

  color += emitCol;

  // Subtle cosmic depth separation haze (preserves silhouettes in deep formations & huge interiors)
  if (uFogDensity > 0.0) {
    float fogFactor = 1.0 - exp(-camDist * uFogDensity);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.62));
  }

  fragColor = vec4(color, 1.0);
}
`;

// ============================================================================
// 3. TRANSLUCENT VOXEL CRYSTAL / HOLOGRAM SHADER (Same 1.0-unit Voxel Grid!)
// ============================================================================
export const TRANSLUCENT_VOXEL_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec3 vLocalNormal;
in vec4 vColor;
in vec4 vMat;
in vec4 vEffect;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform float uTime;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = abs(dot(N, V));
  float fresnel = pow(1.0 - ndv, 2.2);

  // Subtle 1.0-unit voxel grid structure preserved on transparent solid blocks
  vec3 sampleP = vLocalPos - vLocalNormal * 0.01;
  vec3 cellFrac = fract(sampleP);
  vec3 absN = abs(vLocalNormal);
  vec2 uv = (absN.x > 0.5) ? cellFrac.yz : ((absN.y > 0.5) ? cellFrac.xz : cellFrac.xy);
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float fw = length(fwidth(sampleP));
  float fade = 1.0 - smoothstep(0.25, 0.85, fw);
  float gridLine = (1.0 - smoothstep(0.0, 0.09, edge)) * fade;

  float scan = 0.85 + 0.15 * sin(vLocalPos.y * 0.45 - uTime * 3.8 + vLocalPos.z * 0.25);
  vec3 base = vColor.rgb * max(0.45, vMat.z) * scan;
  vec3 edgeCol = mix(base, vec3(0.85, 0.98, 1.0), 0.55);
  vec3 col = mix(base, edgeCol, clamp(fresnel * 0.85 + gridLine * 0.55, 0.0, 1.0));

  float alpha = clamp(0.18 + fresnel * 0.48 + gridLine * 0.22, 0.14, 0.82);
  fragColor = vec4(col * (0.9 + 0.6 * fresnel), alpha);
}
`;

// ============================================================================
// 4. VOLUMETRIC THRUSTER PLUME & SPINAL BEAM CYLINDER SHADER
// ============================================================================
export const VOLUMETRIC_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;    // unit open cylinder/cone: x,y in [-1..1], z in [0..1]
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;     // x = angle [0..1], y = axial [0..1]

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTaper;   // 1.0 = uniform cylinder (beam), <1.0 = tapered thruster plume

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;

void main() {
  float radialScale = mix(1.0, uTaper, aUv.y);
  vec3 p = vec3(aPos.xy * radialScale, aPos.z);
  vec4 wp = uModel * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  gl_Position = uViewProj * wp;
}
`;

export const VOLUMETRIC_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform vec3 uCoreColor;
uniform vec3 uOuterColor;
uniform float uTime;
uniform float uIntensity;
uniform float uMode; // 0 = thruster plume, 1 = spinal beam core/sheath, 2 = shock ring

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  // Center-bright volumetric cylinder density falloff (brightest through center, soft edges!)
  float ndv = abs(dot(N, V));
  float softEdge = pow(ndv, 1.55);

  if (uMode < 0.5) {
    // === ENGINE THRUSTER PLUME ===
    float axial = vUv.y; // 0 at nozzle mouth, 1 at far tail
    float flow1 = noise2(vec2(vUv.x * 10.0, axial * 5.0 - uTime * 7.5));
    float flow2 = noise2(vec2(vUv.x * 22.0 + 3.1, axial * 12.0 - uTime * 13.0));
    float filaments = 0.70 + 0.30 * (flow1 * 0.65 + flow2 * 0.35);

    // Hot condensed core near nozzle mouth, sleek long translucent tail
    float nosePinch = smoothstep(0.0, 0.05, axial);
    float tailFade = pow(clamp(1.0 - axial, 0.0, 1.0), 1.65);
    float coreHot = exp(-axial * 5.2) * pow(ndv, 2.2);

    vec3 col = mix(uOuterColor, uCoreColor, clamp(coreHot * 1.4 + (1.0 - axial) * 0.45, 0.0, 1.0));
    float alpha = softEdge * nosePinch * tailFade * filaments * uIntensity;
    fragColor = vec4(col * alpha * 1.85, clamp(alpha, 0.0, 1.0));
  } else {
    // === FLAGSHIP SPINAL BEAM CANNON ===
    float axial = vUv.y;
    float helix1 = sin((vUv.x * 6.28318 * 3.0) + axial * 28.0 - uTime * 34.0) * 0.5 + 0.5;
    float helix2 = noise2(vec2(vUv.x * 14.0, axial * 22.0 - uTime * 26.0));
    float striation = 0.68 + 0.32 * mix(helix1, helix2, 0.5);

    float endFade = smoothstep(0.0, 0.025, axial) * smoothstep(1.0, 0.96, axial);
    float coreMask = pow(ndv, 2.6);
    vec3 col = mix(uOuterColor, uCoreColor, clamp(coreMask * 1.35, 0.0, 1.0));
    float alpha = softEdge * endFade * striation * uIntensity;
    fragColor = vec4(col * alpha * 2.4, clamp(alpha, 0.0, 1.0));
  }
}
`;

// ============================================================================
// 5. CONFORMAL TRANSLUCENT FLEET ENERGY SHIELD SHADER
// ============================================================================
export const SHIELD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;    // unit sphere vertex
layout(location = 1) in vec3 aNormal;

uniform mat4 uViewProj;
uniform mat4 uModel;   // scales sphere into ship-conformal ellipsoid & places at ship world pos

out vec3 vWorldPos;
out vec3 vLocalDir;
out vec3 vNormal;

void main() {
  vLocalDir = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  // Ellipsoid normal transform (inverse-transpose via dividing normal by scale squared approximations handled cleanly by world normal)
  vec3 sx = vec3(uModel[0].xyz);
  vec3 sy = vec3(uModel[1].xyz);
  vec3 sz = vec3(uModel[2].xyz);
  vec3 worldN = normalize(
    (sx / max(dot(sx, sx), 1e-4)) * aNormal.x +
    (sy / max(dot(sy, sy), 1e-4)) * aNormal.y +
    (sz / max(dot(sz, sz), 1e-4)) * aNormal.z
  );
  vNormal = worldN;
  gl_Position = uViewProj * wp;
}
`;

export const SHIELD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalDir;
in vec3 vNormal;

out vec4 fragColor;

uniform vec3 uCamPos;
uniform float uTime;
uniform float uDeploy;   // 0..1 bow-to-stern deployment sweep progress
uniform float uAlpha;    // overall opacity (fades smoothly 0.38->0 at loop start!)
uniform float uScaleRef; // controls hex pattern density relative to ship size

// Clean hexagonal-chevron grid distance for sci-fi faceted energy weave
float hexPattern(vec2 p) {
  vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(p, s) - s * 0.5;
  vec2 b = mod(p - s * 0.5, s) - s * 0.5;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(gv);
  float d = max(dot(q, normalize(s)), q.x);
  return smoothstep(0.42, 0.49, d);
}

void main() {
  if (uAlpha <= 0.002 || uDeploy <= 0.001) discard;

  // Normalized coordinate along ship length: +1 at bow, -1 at stern -> [0..1] bow-to-stern
  float zFrac = clamp(0.5 - vLocalDir.z * 0.5, 0.0, 1.0);
  // Deployment wavefront traveling cleanly from bow to stern
  float waveFront = uDeploy * 1.18;
  float behindWave = smoothstep(waveFront, waveFront - 0.14, zFrac);
  if (behindWave <= 0.001) discard;

  // Blazing leading arc band right on the expanding shield wavefront!
  float leadingArc = exp(-pow((zFrac - (waveFront - 0.06)) * 18.0, 2.0)) * smoothstep(1.16, 0.92, waveFront);

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = abs(dot(N, V));
  // Gossamer thin face-on so voxel hull stays crystal clear; luminous along grazing silhouettes!
  float fresnel = pow(1.0 - ndv, 3.05);

  // Spherical-cylindrical UV for crisp hex/chevron energy lattice
  float ang = atan(vLocalDir.y, vLocalDir.x);
  vec2 patUv = vec2(ang * 6.4 * uScaleRef, vLocalDir.z * 11.5 * uScaleRef - uTime * 0.65);
  float hex = hexPattern(patUv);

  // Flowing energy ripple bands gliding gently from bow to stern
  float ripple1 = 0.5 + 0.5 * sin(vLocalDir.z * 16.0 - uTime * 4.4 + ang * 2.0);
  float ripple2 = pow(0.5 + 0.5 * sin(vLocalDir.z * 7.0 + uTime * 2.2), 3.0);
  float flow = 0.58 + 0.28 * ripple1 + 0.32 * ripple2;

  vec3 baseCyan = vec3(0.14, 0.78, 1.00);
  vec3 edgeGold = vec3(1.00, 0.86, 0.52);
  vec3 whiteHot = vec3(0.88, 0.99, 1.00);

  vec3 col = mix(baseCyan, whiteHot, clamp(fresnel * 0.70 + hex * 0.35, 0.0, 1.0));
  col = mix(col, edgeGold, leadingArc * 0.68 + pow(fresnel, 4.0) * 0.28);

  float bodyVis = (0.022 + 0.72 * fresnel + hex * (0.032 + 0.28 * fresnel)) * flow;
  float totalIntensity = (bodyVis + leadingArc * 2.25) * behindWave * uAlpha;

  fragColor = vec4(col * totalIntensity * 1.45, clamp(totalIntensity, 0.0, 0.92));
}
`;

// ============================================================================
// 6. GENERIC COLORED ADDITIVE / ALPHA VFX GEOMETRY SHADER (Bolts, Trails, Sparks, Shock Rings, Holo!)
// ============================================================================
// Vertex layout (10 floats = 40 bytes):
//   [0..2] aPos   (vec3 world pos)
//   [3..4] aUv    (vec2 uv)
//   [5..8] aColor (vec4 linear HDR rgba)
//   [9]    aStyle (float: 0=soft radial glow/flare, 1=stretched laser/bolt/ribbon, 2=expanding shock ring, 3=soft backlit dust)
export const VFX_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aColor;
layout(location = 3) in float aStyle;

uniform mat4 uViewProj;

out vec2 vUv;
out vec4 vColor;
out float vStyle;

void main() {
  vUv = aUv;
  vColor = aColor;
  vStyle = aStyle;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const VFX_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColor;
in float vStyle;

out vec4 fragColor;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float mask = 0.0;
  vec3 col = vColor.rgb;

  if (vStyle < 0.5) {
    // 0: Radial soft flare / plasma sphere / star spark / holo dot
    float core = exp(-r * r * 11.0);
    float halo = exp(-r * 3.4) * smoothstep(1.0, 0.2, r) * 0.55;
    mask = core + halo;
    col = mix(col, vec3(1.0, 0.99, 0.95), core * 0.55);
  } else if (vStyle < 1.5) {
    // 1: Velocity-stretched pulse bolt / CIWS tracer / curved missile vapor ribbon
    // vUv.x = across width [0..1], vUv.y = along length [0=tail .. 1=head]
    float across = exp(-p.x * p.x * 7.5) * smoothstep(1.0, 0.15, abs(p.x));
    float along = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float hotHead = exp(-pow((vUv.y - 0.86) * 5.0, 2.0)) * exp(-p.x * p.x * 14.0);
    mask = across * along + hotHead * 0.7;
    col = mix(col, vec3(1.0, 0.98, 0.92), clamp(hotHead * 0.75 + across * 0.25, 0.0, 1.0));
  } else if (vStyle < 2.5) {
    // 2: Expanding crisp shockwave ring / muzzle ring / holo scan ring
    float ring = exp(-pow((r - 0.78) * 10.5, 2.0));
    float inner = exp(-pow((r - 0.68) * 6.0, 2.0)) * 0.35;
    mask = (ring + inner) * smoothstep(1.0, 0.88, r);
  } else {
    // 3: Soft backlit explosion dust cloud / fading missile smoke trail
    float puff = pow(clamp(1.0 - r, 0.0, 1.0), 1.85);
    mask = puff * 0.72;
  }

  float a = mask * vColor.a;
  if (a <= 0.002) discard;
  fragColor = vec4(col * a, clamp(a, 0.0, 1.0));
}
`;

// ============================================================================
// 7. HDR SELECTIVE BLOOM & ACES FILMIC COMPOSITE SHADERS
// ============================================================================
export const BLOOM_THRESHOLD_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform float uThreshold;

void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Soft knee threshold preserves rich chromatic glow around strong light sources without washing out armor
  float knee = 0.45;
  float soft = lum - uThreshold + knee;
  soft = clamp(soft, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(soft, lum - uThreshold) / max(lum, 1e-4);
  // Clamp extreme HDR fireflies gently so bloom stays smooth and sculptural
  vec3 outCol = min(c * max(contrib, 0.0), vec3(7.5));
  fragColor = vec4(outCol, 1.0);
}
`;

export const BLOOM_BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uDir; // (1/w, 0) or (0, 1/h)

void main() {
  // 9-tap crisp Gaussian kernel
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uBloom3;
uniform float uExposure;
uniform float uBloomStrength;

// Narkowicz ACES Filmic Tone Mapping Curve (preserves highlight hue & crisp shadows)
vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Interleaved gradient noise dither to eliminate 8-bit sky banding
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 scene = texture(uSceneTex, vUv).rgb;
  vec3 bloom =
    texture(uBloom1, vUv).rgb * 0.52 +
    texture(uBloom2, vUv).rgb * 0.33 +
    texture(uBloom3, vUv).rgb * 0.22;

  vec3 hdr = (scene + bloom * uBloomStrength) * uExposure;

  // Very subtle cinema lens vignette framing the screen edges cleanly
  vec2 centered = vUv * 2.0 - 1.0;
  float vig = 1.0 - dot(centered, centered) * 0.11;
  hdr *= clamp(vig, 0.78, 1.0);

  vec3 mapped = acesToneMap(hdr);
  // Linear -> sRGB gamma
  vec3 srgb = pow(mapped, vec3(1.0 / 2.2));
  // Subtle +/- 0.5 LSB dither
  srgb += (ign(gl_FragCoord.xy) - 0.5) / 255.0;

  fragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;
