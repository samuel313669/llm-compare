// GLSL ES 3.00 Shader Suite:
// - Shadow Map Pass
// - PBR 3D Solid Shader (Cook-Torrance GGX, Procedural HDR Forge/Studio IBL, Forged Hammer Micro-Normal,
//   Blackbody Thermal Emissive, 6 Dynamic Lights, 9-Tap PCF Soft Shadows)
// - 3D Textured Plane Shader (unified depth occlusion + alpha cutout for holes)
// - 3D Particle Glow & 3D Volumetric Trail Ribbon Shaders
// - Physical Depth-of-Field Bokeh Shader (reads real hardware DEPTH_COMPONENT24 texture)
// - Effects Shaders: Separable Gaussian Blur, Glow Extract+Add, Drop Shadow, HSL, Mask/TrackMatte
// - 5 Blend Modes (Normal, Add, Screen, Multiply, Overlay) with exact Premultiplied Alpha
// - Motion Blur Accumulation & Object ID Picking Shaders

export const QUAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}
`;

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {
  // Depth written automatically
}
`;

export const PICK_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
uniform mat4 uModel;
void main() {
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}
`;

export const PICK_FS = `#version 300 es
precision highp float;
uniform vec4 uPickColor;
out vec4 fragColor;
void main() {
  fragColor = uPickColor;
}
`;

export const PBR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vNormal = normalize(uNormalMat * aNorm);
  vUv = aUv;
  vShadowCoord = uLightVP * wp;
  gl_Position = uVP * wp;
}
`;

export const PBR_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vShadowCoord;

uniform vec3 uCamPos;
uniform vec3 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uOpacity;
uniform float uHammerTexture;
uniform int uReceiveShadow;
uniform int uHasShadowMap;
uniform sampler2D uShadowMap;
uniform float uTime;

// Up to 6 dynamic lights: type 0 = directional, 1 = point
uniform int uLightCount;
uniform int uLightTypes[6];
uniform vec3 uLightPosDir[6]; // world pos (point) or normalized direction TO light (directional)
uniform vec3 uLightColors[6];
uniform float uLightIntensities[6];
uniform float uLightRadii[6];
uniform int uShadowLightIndex;

out vec4 fragColor;

const float PI = 3.14159265359;

// 3D value noise for forged hammer micro-dimples & anisotropic brushed metal grain
float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0,0,0));
  float n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0));
  float n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1));
  float n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1));
  float n111 = hash31(i + vec3(1,1,1));
  float x00 = mix(n000, n100, f.x);
  float x10 = mix(n010, n110, f.x);
  float x01 = mix(n001, n101, f.x);
  float x11 = mix(n011, n111, f.x);
  return mix(mix(x00, x10, f.y), mix(x01, x11, f.y), f.z);
}

float fbmForge(vec3 p) {
  float v = 0.0;
  v += 0.55 * noise3(p * 0.045);
  v += 0.30 * noise3(p * 0.115 + 17.3);
  v += 0.15 * noise3(p * 0.28 - 9.1);
  return v;
}

// Self-generated Studio + Foundry HDR IBL Environment Map
// AE coords: -Y is UP (sky/softbox), +Y is DOWN (warm forge floor/hearth)
vec3 sampleForgeEnv(vec3 dir, float rough) {
  vec3 d = normalize(dir);
  float up = -d.y; // +1 toward ceiling, -1 toward floor

  // Cool industrial tungsten/steel studio base gradient
  vec3 skyCol = vec3(0.24, 0.30, 0.40);
  vec3 horizonCol = vec3(0.11, 0.12, 0.15);
  vec3 floorCol = vec3(0.22, 0.08, 0.03); // warm forge floor bounce!

  vec3 env = up > 0.0
    ? mix(horizonCol, skyCol, pow(up, 0.65))
    : mix(horizonCol, floorCol, pow(-up, 0.6));

  // Softness scales specular reflection lobes with roughness
  float sharp = mix(42.0, 2.2, rough * rough);

  // Studio overhead key softbox strip (cool-neutral high luminance)
  vec3 keyDir = normalize(vec3(-0.32, -0.82, -0.48));
  float keyLobe = pow(max(dot(d, keyDir), 0.0), sharp);
  env += vec3(2.8, 2.95, 3.35) * keyLobe * mix(1.3, 0.25, rough);

  // Dramatic warm forge hearth rim strip (right-below amber glow)
  vec3 rimDir = normalize(vec3(0.68, 0.18, -0.71));
  float rimLobe = pow(max(dot(d, rimDir), 0.0), sharp * 0.7);
  env += vec3(3.1, 1.35, 0.38) * rimLobe * mix(1.15, 0.22, rough);

  // Crisp cool steel back-left edge kicker
  vec3 backDir = normalize(vec3(-0.78, -0.35, 0.52));
  float backLobe = pow(max(dot(d, backDir), 0.0), sharp * 0.85);
  env += vec3(1.15, 1.65, 2.55) * backLobe * mix(1.0, 0.2, rough);

  // Subtle horizontal studio reflection band for gleaming metallic bevels
  float band = exp(-pow(abs(d.y + 0.18) * mix(9.0, 1.8, rough), 2.0));
  env += vec3(0.45, 0.48, 0.56) * band * (1.0 - rough * 0.6);

  return env;
}

float distributionGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);
  return a2 / max(PI * denom * denom, 1e-5);
}

float geometrySchlickGGX(float NdotV, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) / 8.0;
  return NdotV / max(NdotV * (1.0 - k) + k, 1e-5);
}

float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
  return geometrySchlickGGX(max(dot(N, V), 0.0), roughness) *
         geometrySchlickGGX(max(dot(N, L), 0.0), roughness);
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 fresnelSchlickRoughness(float cosTheta, vec3 F0, float roughness) {
  return F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

float computeShadowPCF(vec4 sc, vec3 N, vec3 L) {
  if (uReceiveShadow == 0 || uHasShadowMap == 0) return 1.0;
  vec3 proj = sc.xyz / max(sc.w, 1e-5);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z > 0.999) {
    return 1.0;
  }
  float ndotl = max(dot(N, L), 0.0);
  float bias = max(0.0032 * (1.0 - ndotl), 0.0008);
  vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
  float shadow = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float pcfDepth = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.65).r;
      shadow += (proj.z - bias > pcfDepth) ? 0.0 : 1.0;
    }
  }
  return shadow / 9.0;
}

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);

  float grain = 0.5;
  float rough = clamp(uRoughness, 0.04, 0.98);
  vec3 albedo = uBaseColor;

  if (uHammerTexture > 0.01) {
    // Procedural forged hammered steel micro-relief & subtle carbon patina
    float e = 1.8;
    float h0 = fbmForge(vLocalPos);
    float hx = fbmForge(vLocalPos + vec3(e, 0.0, 0.0));
    float hy = fbmForge(vLocalPos + vec3(0.0, e, 0.0));
    float hz = fbmForge(vLocalPos + vec3(0.0, 0.0, e));
    vec3 grad = vec3(hx - h0, hy - h0, hz - h0) / e;
    N = normalize(N - grad * (uHammerTexture * 1.35));
    grain = h0;
    rough = clamp(rough + (h0 - 0.5) * 0.22 * uHammerTexture, 0.05, 0.98);
    albedo *= mix(0.84, 1.14, h0 * uHammerTexture + 0.5 * (1.0 - uHammerTexture));
  }

  float metallic = clamp(uMetallic, 0.0, 1.0);
  vec3 F0 = mix(vec3(0.04), albedo, metallic);

  float mainShadow = (uShadowLightIndex >= 0 && uShadowLightIndex < uLightCount && uLightTypes[uShadowLightIndex] == 0)
    ? computeShadowPCF(vShadowCoord, N, normalize(uLightPosDir[uShadowLightIndex]))
    : 1.0;

  vec3 Lo = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    if (i >= uLightCount) break;
    vec3 L;
    float atten = 1.0;
    if (uLightTypes[i] == 0) {
      L = normalize(uLightPosDir[i]);
    } else {
      vec3 toL = uLightPosDir[i] - vWorldPos;
      float d = length(toL);
      L = toL / max(d, 1e-4);
      float r = max(uLightRadii[i], 10.0);
      float fall = clamp(1.0 - d / r, 0.0, 1.0);
      atten = fall * fall / (1.0 + (d / r) * (d / r) * 2.0);
    }

    vec3 H = normalize(V + L);
    float NdotL = max(dot(N, L), 0.0);
    if (NdotL <= 0.0001) continue;

    float D = distributionGGX(N, H, rough);
    float G = geometrySmith(N, V, L, rough);
    vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
    vec3 spec = (D * G * F) / max(4.0 * max(dot(N, V), 0.0) * NdotL, 0.001);
    vec3 kD = (vec3(1.0) - F) * (1.0 - metallic);
    vec3 rad = uLightColors[i] * uLightIntensities[i] * atten;

    float shadow = (i == uShadowLightIndex) ? mainShadow : 1.0;
    Lo += (kD * albedo / PI + spec) * rad * NdotL * shadow;
  }

  // IBL Diffuse & Specular Environment Lighting
  vec3 R = reflect(-V, N);
  vec3 F_ibl = fresnelSchlickRoughness(max(dot(N, V), 0.0), F0, rough);
  vec3 kD_ibl = (1.0 - F_ibl) * (1.0 - metallic);
  vec3 envDiff = sampleForgeEnv(N, 0.92);
  vec3 envSpec = sampleForgeEnv(R, rough);
  float ambShadow = mix(0.42, 1.0, mainShadow);
  vec3 ambient = (kD_ibl * albedo * envDiff * 0.42 + F_ibl * envSpec * mix(0.92, 0.24, rough * rough)) * ambShadow;

  // Blackbody Incandescent Forged Heat Emissive:
  // Preserves 3D bevels, cavities & hammered normal relief (cool dark orange crevices -> blazing golden-amber ridges!)
  vec3 emissive = vec3(0.0);
  if (uEmissiveIntensity > 0.001) {
    float ndotv = abs(dot(N, V));
    float bevelEdge = pow(1.0 - ndotv, 1.4);
    // Modulate heat by surface grain + bevel angle + subtle normal shading so 3D sculpture reads vividly even when white-hot!
    float heatPattern = clamp(0.48 + 0.55 * grain + 0.48 * bevelEdge, 0.22, 1.55);
    float ePower = uEmissiveIntensity * heatPattern;
    vec3 deepRed = vec3(0.52, 0.04, 0.005);
    vec3 moltenOrange = uEmissiveColor; // rich #ff4d0a
    vec3 goldWhite = vec3(1.0, 0.86, 0.42);
    vec3 thermalCol = ePower > 1.15
      ? mix(moltenOrange, goldWhite, clamp((ePower - 1.15) * 0.58, 0.0, 0.88))
      : mix(deepRed, moltenOrange, clamp(ePower / 1.15, 0.0, 1.0));
    emissive = thermalCol * (ePower * 0.92);
  }

  vec3 color = ambient + Lo + emissive;
  // ACES Filmic tone mapping preserving rich orange-gold saturation without clipping to flat white
  color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));

  float alpha = clamp(uOpacity, 0.0, 1.0);
  fragColor = vec4(color * alpha, alpha);
}
`;

// 3D Textured Plane (for 3D Shape / Text / Precomp layers participating in unified 3D depth space!)
export const PLANE3D_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=2) in vec2 aUv;
uniform mat4 uVP;
uniform mat4 uModel;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}
`;

export const PLANE3D_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  if (c.a < 0.01) discard;
  fragColor = c * uOpacity;
}
`;

// 3D Point-Sprite Particle Spark Shader (depth-tested against 3D solids!)
export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in float aSize;
layout(location=2) in vec4 aColor;

uniform mat4 uVP;
uniform float uViewportHeight;
uniform float uFocalScale;

out vec4 vColor;

void main() {
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 10.0);
  gl_PointSize = clamp((aSize * uFocalScale * uViewportHeight) / dist, 1.5, 96.0);
  vColor = aColor;
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.2);
  float halo = pow(1.0 - r2, 1.8) * 0.65;
  float a = clamp((core + halo) * vColor.a, 0.0, 1.0);
  vec3 col = mix(vColor.rgb, vec3(1.0, 0.98, 0.92), core * 0.65) * (1.2 + core * 0.8);
  fragColor = vec4(col * a, a);
}
`;

// 3D Volumetric Spark Trail Ribbon Shader (depth-tested against 3D solids!)
export const TRAIL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
layout(location=2) in float aSide; // -1..+1 across width
uniform mat4 uVP;
out vec4 vColor;
out float vSide;
void main() {
  vColor = aColor;
  vSide = aSide;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

export const TRAIL_FS = `#version 300 es
precision highp float;
in vec4 vColor;
in float vSide;
out vec4 fragColor;
void main() {
  float across = max(0.0, 1.0 - abs(vSide));
  float a = pow(across, 1.4) * vColor.a;
  vec3 col = mix(vColor.rgb, vec3(1.0, 0.96, 0.82), pow(across, 3.0) * 0.65);
  fragColor = vec4(col * a, a);
}
`;

// Physical Depth-of-Field Post-Process reading REAL hardware DEPTH_COMPONENT24 texture!
export const DOF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uColorTex;
uniform sampler2D uDepthTex;
uniform vec2 uTexelSize;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uAperture;
out vec4 fragColor;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 1e-4);
}

void main() {
  vec4 center = texture(uColorTex, vUv);
  if (uAperture <= 0.05) {
    fragColor = center;
    return;
  }
  float rawD = texture(uDepthTex, vUv).r;
  float linD = (rawD >= 0.9999) ? uFar * 0.6 : linearizeDepth(rawD);
  float coc = clamp(abs(linD - uFocusDist) * uAperture * 0.00085, 0.0, 1.0);
  if (coc < 0.02) {
    fragColor = center;
    return;
  }
  float maxRadius = coc * 13.0;
  vec4 acc = center;
  float wSum = 1.0;
  const float GOLDEN = 2.39996323;
  for (int i = 1; i <= 12; i++) {
    float fi = float(i);
    float r = sqrt(fi / 12.0) * maxRadius;
    float ang = fi * GOLDEN;
    vec2 off = vec2(cos(ang), sin(ang)) * r * uTexelSize;
    vec2 suv = clamp(vUv + off, vec2(0.001), vec2(0.999));
    float sRaw = texture(uDepthTex, suv).r;
    float sLin = (sRaw >= 0.9999) ? uFar * 0.6 : linearizeDepth(sRaw);
    float sCoc = clamp(abs(sLin - uFocusDist) * uAperture * 0.00085, 0.0, 1.0);
    // Prevent background bleeding over sharp foreground
    float w = (sLin < linD) ? 1.0 : smoothstep(0.0, 0.2, sCoc + 0.05);
    acc += texture(uColorTex, suv) * w;
    wSum += w;
  }
  fragColor = acc / wSum;
}
`;

// Separable Gaussian Blur (used by Gaussian Blur FX, Glow FX, Drop Shadow FX, and Mask Feather!)
export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir; // (1/w, 0) or (0, 1/h)
uniform float uRadius;
out vec4 fragColor;

void main() {
  if (uRadius <= 0.25) {
    fragColor = texture(uTex, vUv);
    return;
  }
  int taps = int(clamp(ceil(uRadius * 0.45), 1.0, 10.0));
  float sigma = max(float(taps) * 0.48, 0.7);
  vec4 sum = texture(uTex, vUv);
  float wSum = 1.0;
  float stepScale = uRadius / float(taps);
  for (int i = 1; i <= 10; i++) {
    if (i > taps) break;
    float fi = float(i);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    vec2 off = uDir * (fi * stepScale);
    sum += texture(uTex, vUv + off) * w;
    sum += texture(uTex, vUv - off) * w;
    wSum += 2.0 * w;
  }
  fragColor = sum / wSum;
}
`;

// Glow threshold extract
export const GLOW_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
uniform vec3 uGlowColor;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  vec3 unp = c.a > 1e-4 ? c.rgb / c.a : vec3(0.0);
  float lum = dot(unp, vec3(0.2126, 0.7152, 0.0722));
  float excess = smoothstep(uThreshold, uThreshold + 0.35, lum) * c.a;
  vec3 tinted = mix(unp, uGlowColor * max(lum, 0.65), 0.35);
  fragColor = vec4(tinted * excess, excess);
}
`;

// Glow additive combine (preserving alpha cleanly so glow extends past original layer silhouette!)
export const GLOW_COMBINE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBaseTex;
uniform sampler2D uBlurTex;
uniform float uIntensity;
out vec4 fragColor;
void main() {
  vec4 base = texture(uBaseTex, vUv);
  vec4 glow = texture(uBlurTex, vUv) * uIntensity;
  vec3 rgb = base.rgb + glow.rgb;
  float a = clamp(base.a + glow.a * 0.85, 0.0, 1.0);
  fragColor = vec4(rgb, a);
}
`;

// Drop Shadow combine: draws blurred tinted shifted silhouette BEHIND original layer
export const DROPSHADOW_COMBINE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBaseTex;
uniform sampler2D uShadowBlurTex;
uniform vec2 uOffsetUv;
uniform vec3 uShadowColor;
uniform float uShadowOpacity;
out vec4 fragColor;
void main() {
  vec4 base = texture(uBaseTex, vUv);
  vec2 suv = vUv - uOffsetUv;
  float sa = (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0)
    ? texture(uShadowBlurTex, suv).a * uShadowOpacity
    : 0.0;
  vec4 sh = vec4(uShadowColor * sa, sa);
  // Source-over: base over shadow (both premultiplied)
  fragColor = base + sh * (1.0 - base.a);
}
`;

// Hue / Saturation / Lightness FX
export const HSL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uHue;        // -180..180 deg
uniform float uSaturation; // -100..100 %
uniform float uLightness;  // -100..100 %
out vec4 fragColor;

vec3 rgb2hsl(vec3 c) {
  float mx = max(max(c.r, c.g), c.b);
  float mn = min(min(c.r, c.g), c.b);
  float l = (mx + mn) * 0.5;
  float d = mx - mn;
  float h = 0.0, s = 0.0;
  if (d > 1e-5) {
    s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
    if (mx == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
    else h = (c.r - c.g) / d + 4.0;
    h /= 6.0;
  }
  return vec3(h, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0/6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0/3.0) return p + (q - p) * (2.0/3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y <= 1e-5) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0/3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0/3.0)
  );
}

void main() {
  vec4 c = texture(uTex, vUv);
  if (c.a < 1e-4) { fragColor = vec4(0.0); return; }
  vec3 unp = clamp(c.rgb / c.a, 0.0, 1.0);
  vec3 hsl = rgb2hsl(unp);
  hsl.x = fract(hsl.x + uHue / 360.0);
  hsl.y = clamp(hsl.y * (1.0 + uSaturation / 100.0), 0.0, 1.0);
  hsl.z = clamp(hsl.z + uLightness / 100.0, 0.0, 1.0);
  vec3 outRgb = hsl2rgb(hsl);
  fragColor = vec4(outRgb * c.a, c.a);
}
`;

// Mask & Track Matte Application (premultiplied)
export const MASK_MATTE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrcTex;
uniform sampler2D uMaskTex;
uniform int uMode; // 0=alpha, 1=alphaInv, 2=luma, 3=lumaInv
out vec4 fragColor;
void main() {
  vec4 src = texture(uSrcTex, vUv);
  vec4 m = texture(uMaskTex, vUv);
  float factor = m.a;
  if (uMode == 1) factor = 1.0 - m.a;
  else if (uMode == 2) factor = dot(m.rgb, vec3(0.2126, 0.7152, 0.0722));
  else if (uMode == 3) factor = 1.0 - dot(m.rgb, vec3(0.2126, 0.7152, 0.0722));
  factor = clamp(factor, 0.0, 1.0);
  fragColor = src * factor;
}
`;

// Exact Premultiplied Alpha Compositor with 5 Blend Modes:
// 0 = Normal, 1 = Add, 2 = Screen, 3 = Multiply, 4 = Overlay
export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uDstTex;
uniform sampler2D uSrcTex;
uniform int uBlendMode;
uniform float uOpacity;
out vec4 fragColor;

float overlayCh(float d, float s) {
  return d < 0.5 ? (2.0 * d * s) : (1.0 - 2.0 * (1.0 - d) * (1.0 - s));
}

void main() {
  vec4 dst = texture(uDstTex, vUv);
  vec4 src = texture(uSrcTex, vUv) * clamp(uOpacity, 0.0, 1.0);
  float sa = src.a;
  float da = dst.a;

  if (sa < 1e-5) { fragColor = dst; return; }
  vec3 sc = src.rgb / max(sa, 1e-5);
  vec3 dc = da > 1e-5 ? (dst.rgb / da) : vec3(0.0);

  vec3 blended = sc;
  if (uBlendMode == 1) { // Add
    vec3 outRgb = dst.rgb + src.rgb;
    float outA = clamp(da + sa * (1.0 - da), 0.0, 1.0);
    fragColor = vec4(outRgb, outA);
    return;
  } else if (uBlendMode == 2) { // Screen
    blended = 1.0 - (1.0 - dc) * (1.0 - sc);
  } else if (uBlendMode == 3) { // Multiply
    blended = dc * sc;
  } else if (uBlendMode == 4) { // Overlay
    blended = vec3(overlayCh(dc.r, sc.r), overlayCh(dc.g, sc.g), overlayCh(dc.b, sc.b));
  }

  // Standard Porter-Duff generalized blend with premultiplied alpha (handles transparent/semi-transparent dst accurately!)
  float outA = sa + da * (1.0 - sa);
  vec3 outPremul = sa * (1.0 - da) * sc + (1.0 - sa) * dst.rgb + sa * da * blended;
  fragColor = vec4(outPremul, clamp(outA, 0.0, 1.0));
}
`;

// Simple Copy / Accumulation / Present Shader
export const COPY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uWeight;
out vec4 fragColor;
void main() {
  fragColor = texture(uTex, vUv) * uWeight;
}
`;
