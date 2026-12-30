// WebGL 2 (GLSL ES 3.00) Shaders for 3D PBR + Forge/Studio HDR IBL + PCF Soft Shadows,
// 3D Particles & Ribbon Trails, Per-Pixel Depth of Field, GPU Effects, Track Mattes & 5 Blend Modes

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 2) in vec2 a_uv;

uniform mat4 u_model;
uniform mat4 u_lightVP;

out vec2 v_uv;

void main() {
  v_uv = a_uv;
  gl_Position = u_lightVP * u_model * vec4(a_pos, 1.0);
}
`;

export const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform bool u_useTex;
uniform sampler2D u_tex;

out vec4 fragColor;

vec4 packDepth(float depth) {
  const vec4 bitShift = vec4(16777216.0, 65536.0, 256.0, 1.0);
  const vec4 bitMask = vec4(0.0, 1.0 / 256.0, 1.0 / 256.0, 1.0 / 256.0);
  vec4 res = fract(depth * bitShift);
  res -= res.xxyz * bitMask;
  return res;
}

void main() {
  if (u_useTex) {
    vec4 t = texture(u_tex, v_uv);
    if (t.a < 0.2) discard;
  }
  fragColor = packDepth(clamp(gl_FragCoord.z, 0.0, 1.0));
}
`;

export const PBR_3D_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;

uniform mat4 u_model;
uniform mat4 u_vp;
uniform mat4 u_lightVP;

out vec3 v_worldPos;
out vec3 v_normal;
out vec2 v_uv;
out vec4 v_lightClip;

void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_worldPos = wp.xyz;
  // Normal transform handling non-uniform scale via inverse-transpose of upper 3x3
  mat3 m3 = mat3(u_model);
  mat3 normalMat = transpose(inverse(m3));
  v_normal = normalize(normalMat * a_normal);
  v_uv = a_uv;
  v_lightClip = u_lightVP * wp;
  gl_Position = u_vp * wp;
}
`;

export const PBR_3D_FS = `#version 300 es
precision highp float;

in vec3 v_worldPos;
in vec3 v_normal;
in vec2 v_uv;
in vec4 v_lightClip;

uniform vec3 u_camPos;
uniform vec3 u_baseColor;
uniform float u_metallic;
uniform float u_roughness;
uniform vec3 u_emissive;
uniform float u_opacity;

uniform bool u_useTex;
uniform bool u_unlitTex;
uniform sampler2D u_tex;

uniform bool u_receiveShadows;
uniform bool u_hasShadowMap;
uniform sampler2D u_shadowMap;

uniform int u_lightCount;
uniform int u_lightType[4];      // 0 = directional, 1 = point
uniform vec3 u_lightPos[4];
uniform vec3 u_lightDir[4];
uniform vec3 u_lightColor[4];
uniform float u_lightIntensity[4];

out vec4 fragColor;

const float PI = 3.14159265359;

float unpackDepth(vec4 rgba) {
  const vec4 bitShift = vec4(1.0 / 16777216.0, 1.0 / 65536.0, 1.0 / 256.0, 1.0);
  return dot(rgba, bitShift);
}

// Procedural HDR Workshop & Blacksmith Forge Environment Map (varies smoothly with reflection dir & roughness!)
vec3 sampleForgeEnvironment(vec3 dir, float rough) {
  vec3 d = normalize(dir);
  // Note: AE 3D space has -Y up (sky) and +Y down (forge hearth glow)!
  float skyUp = clamp(-d.y * 0.5 + 0.5, 0.0, 1.0);
  float hearthDown = clamp(d.y * 0.65 + 0.35, 0.0, 1.0);

  vec3 coolSky = vec3(0.18, 0.25, 0.38) * pow(skyUp, 1.3);
  vec3 warmForge = vec3(0.46, 0.17, 0.05) * pow(hearthDown, 2.0);
  vec3 horizon = vec3(0.11, 0.12, 0.15);

  // Studio specular reflection strips so smooth metals clearly show anisotropic-like highlights across bevels!
  float specPow = mix(42.0, 2.5, clamp(rough * rough, 0.0, 1.0));
  float specGain = mix(1.45, 0.22, rough);
  float strip1 = pow(max(0.0, dot(d, normalize(vec3(-0.55, -0.65, -0.52)))), specPow) * specGain;
  float strip2 = pow(max(0.0, dot(d, normalize(vec3(0.68, -0.35, -0.62)))), specPow * 0.75) * specGain * 0.75;
  float forgeLobe = pow(max(0.0, dot(d, normalize(vec3(0.0, 0.82, -0.55)))), mix(18.0, 2.0, rough)) * mix(0.85, 0.25, rough);

  return horizon + coolSky + warmForge
       + vec3(0.95, 0.97, 1.0) * strip1
       + vec3(0.55, 0.75, 1.0) * strip2
       + vec3(1.0, 0.48, 0.14) * forgeLobe;
}

float distributionGGX(vec3 N, vec3 H, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float NdotH2 = NdotH * NdotH;
  float denom = (NdotH2 * (a2 - 1.0) + 1.0);
  denom = PI * denom * denom;
  return a2 / max(denom, 0.0001);
}

float geometrySchlickGGX(float NdotV, float rough) {
  float r = (rough + 1.0);
  float k = (r * r) / 8.0;
  return NdotV / max(NdotV * (1.0 - k) + k, 0.0001);
}

float geometrySmith(vec3 N, vec3 V, vec3 L, float rough) {
  float ggx2 = geometrySchlickGGX(max(dot(N, V), 0.0), rough);
  float ggx1 = geometrySchlickGGX(max(dot(N, L), 0.0), rough);
  return ggx1 * ggx2;
}

vec3 fresnelSchlickRoughness(float cosTheta, vec3 F0, float rough) {
  return F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

float computeShadowFactor(vec4 lightClip, vec3 N, vec3 L) {
  if (!u_receiveShadows || !u_hasShadowMap) return 1.0;
  vec3 proj = lightClip.xyz / max(lightClip.w, 0.0001);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z > 1.0 || proj.z < 0.0) {
    return 1.0;
  }
  float bias = max(0.0035 * (1.0 - abs(dot(N, L))), 0.0012);
  vec2 texel = vec2(1.0 / 1024.0);
  float lit = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      float closest = unpackDepth(texture(u_shadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.25));
      lit += (proj.z - bias <= closest) ? 1.0 : 0.0;
    }
  }
  return mix(0.22, 1.0, lit / 9.0);
}

void main() {
  vec3 albedo = u_baseColor;
  float alpha = clamp(u_opacity, 0.0, 1.0);

  if (u_useTex) {
    vec4 texCol = texture(u_tex, v_uv);
    // Discard transparent holes & cutouts so 3D planes never block objects behind holes!
    if (texCol.a < 0.015) discard;
    vec3 unpremult = texCol.rgb / max(texCol.a, 0.001);
    if (u_unlitTex) {
      float outA = texCol.a * alpha;
      fragColor = vec4(unpremult * outA, outA);
      return;
    }
    albedo *= unpremult;
    alpha *= texCol.a;
  }

  if (alpha < 0.005) discard;

  vec3 N = normalize(v_normal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(u_camPos - v_worldPos);
  float NdotV = max(dot(N, V), 0.001);

  float metallic = clamp(u_metallic, 0.0, 1.0);
  float rough = clamp(u_roughness, 0.05, 1.0);

  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  vec3 Lo = vec3(0.0);

  for (int i = 0; i < 4; i++) {
    if (i >= u_lightCount) break;
    vec3 L;
    float atten = 1.0;
    if (u_lightType[i] == 0) {
      L = normalize(-u_lightDir[i]);
    } else {
      vec3 toLight = u_lightPos[i] - v_worldPos;
      float d = length(toLight);
      L = toLight / max(d, 0.001);
      atten = 1.0 / (1.0 + 0.0009 * d + 0.0000022 * d * d);
    }

    float NdotL = max(dot(N, L), 0.0);
    if (NdotL <= 0.0) continue;

    vec3 H = normalize(V + L);
    vec3 radiance = u_lightColor[i] * u_lightIntensity[i] * atten;

    float NDF = distributionGGX(N, H, rough);
    float G = geometrySmith(N, V, L, rough);
    vec3 F = fresnelSchlickRoughness(max(dot(H, V), 0.0), F0, rough);

    vec3 numerator = NDF * G * F;
    float denom = 4.0 * NdotV * NdotL + 0.0001;
    vec3 specular = numerator / denom;

    vec3 kS = F;
    vec3 kD = (vec3(1.0) - kS) * (1.0 - metallic);

    float shadow = (i == 0) ? computeShadowFactor(v_lightClip, N, L) : 1.0;
    Lo += (kD * albedo / PI + specular) * radiance * NdotL * shadow;
  }

  // Environment IBL Diffuse + View-Dependent Reflection
  vec3 R = reflect(-V, N);
  vec3 kS_ibl = fresnelSchlickRoughness(NdotV, F0, rough);
  vec3 kD_ibl = (1.0 - kS_ibl) * (1.0 - metallic);

  vec3 envDiffuse = sampleForgeEnvironment(N, 0.92) * albedo * kD_ibl * 0.65;
  vec3 envSpec = sampleForgeEnvironment(R, rough) * (kS_ibl * (1.0 - rough * 0.42) + metallic * 0.12);

  vec3 hdrColor = envDiffuse + envSpec + Lo + u_emissive;

  // ACES Filmic Tone Mapping (preserves glowing white-gold hot metal highlights cleanly!)
  vec3 x = max(vec3(0.0), hdrColor);
  vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  mapped = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.15));

  fragColor = vec4(mapped * alpha, alpha);
}
`;

export const PARTICLE_3D_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec2 a_quadUV;
layout(location = 2) in vec4 a_color;

uniform mat4 u_vp;

out vec2 v_uv;
out vec4 v_color;

void main() {
  v_uv = a_quadUV;
  v_color = a_color;
  gl_Position = u_vp * vec4(a_pos, 1.0);
}
`;

export const PARTICLE_3D_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec4 v_color;

uniform bool u_isRibbon;

out vec4 fragColor;

void main() {
  float falloff = 1.0;
  if (u_isRibbon) {
    float edge = abs(v_uv.y * 2.0 - 1.0);
    falloff = smoothstep(1.0, 0.15, edge);
  } else {
    float r = length(v_uv * 2.0 - 1.0);
    if (r > 1.0) discard;
    falloff = pow(1.0 - r, 1.65);
  }
  float a = clamp(v_color.a * falloff, 0.0, 1.0);
  if (a < 0.004) discard;
  // Bright incandescent core boost
  vec3 col = v_color.rgb * (1.0 + falloff * 0.45);
  fragColor = vec4(col * a, a);
}
`;

export const QUAD_VS = `#version 300 es
precision highp float;
const vec2 POS[6] = vec2[6](
  vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),
  vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0)
);
out vec2 v_uv;
void main() {
  vec2 p = POS[gl_VertexID];
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// True Per-Pixel Depth of Field Shader using 24-bit hardware depth buffer!
export const DOF_FS = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform sampler2D u_colorTex;
uniform sampler2D u_depthTex;
uniform vec2 u_texelSize;
uniform float u_near;
uniform float u_far;
uniform float u_focusDist;
uniform float u_aperture;

out vec4 fragColor;

float linearizeDepth(float d) {
  float z_ndc = d * 2.0 - 1.0;
  return (2.0 * u_near * u_far) / max(u_far + u_near - z_ndc * (u_far - u_near), 0.001);
}

float calcCoC(float rawDepth) {
  if (rawDepth >= 0.99995) return 0.0; // Empty background
  float z = linearizeDepth(rawDepth);
  return clamp((abs(z - u_focusDist) / max(z, 1.0)) * u_aperture * 0.62, 0.0, 14.0);
}

void main() {
  vec4 centerCol = texture(u_colorTex, v_uv);
  if (u_aperture <= 0.15) {
    fragColor = centerCol;
    return;
  }

  float centerRawD = texture(u_depthTex, v_uv).r;
  float centerCoC = calcCoC(centerRawD);
  float centerZ = centerRawD >= 0.99995 ? u_far : linearizeDepth(centerRawD);

  if (centerCoC < 0.35) {
    fragColor = centerCol;
    return;
  }

  // 16-tap Vogel golden-angle bokeh disc gather
  vec4 sum = centerCol;
  float wSum = 1.0;
  const float GOLDEN_ANGLE = 2.39996323;

  for (int i = 1; i <= 16; i++) {
    float fi = float(i);
    float r = sqrt(fi / 16.5) * centerCoC;
    float theta = fi * GOLDEN_ANGLE;
    vec2 offset = vec2(cos(theta), sin(theta)) * r * u_texelSize;
    vec2 uv = clamp(v_uv + offset, vec2(0.001), vec2(0.999));

    vec4 sCol = texture(u_colorTex, uv);
    float sRawD = texture(u_depthTex, uv).r;
    float sCoC = calcCoC(sRawD);
    float sZ = sRawD >= 0.99995 ? u_far : linearizeDepth(sRawD);

    // Prevent sharp foreground surfaces from bleeding onto blurry background
    float w = (sZ < centerZ - 8.0) ? clamp(sCoC / max(centerCoC, 0.5), 0.08, 1.0) : 1.0;
    sum += sCol * w;
    wSum += w;
  }

  fragColor = sum / wSum;
}
`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_dir; // e.g. (texelX, 0) or (0, texelY)
uniform float u_radius;

out vec4 fragColor;

void main() {
  if (u_radius <= 0.25) {
    fragColor = texture(u_tex, v_uv);
    return;
  }
  float sigma = max(u_radius * 0.45, 0.5);
  float twoSigma2 = 2.0 * sigma * sigma;
  vec4 acc = texture(u_tex, v_uv);
  float wSum = 1.0;
  float stepScale = max(1.0, u_radius / 10.0);

  for (int i = 1; i <= 10; i++) {
    float x = float(i) * stepScale;
    if (x > u_radius + 0.5) break;
    float w = exp(-(x * x) / twoSigma2);
    vec2 off = u_dir * x;
    acc += texture(u_tex, clamp(v_uv + off, vec2(0.001), vec2(0.999))) * w;
    acc += texture(u_tex, clamp(v_uv - off, vec2(0.001), vec2(0.999))) * w;
    wSum += 2.0 * w;
  }
  fragColor = acc / wSum;
}
`;

export const GLOW_BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_threshold;
uniform vec3 u_glowColor;
out vec4 fragColor;

void main() {
  vec4 c = texture(u_tex, v_uv);
  float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float bright = max(0.0, lum - u_threshold) / max(1.0 - u_threshold, 0.05);
  vec3 tinted = mix(c.rgb, u_glowColor * max(c.a, lum), 0.55) * bright;
  fragColor = vec4(tinted, clamp(bright * c.a, 0.0, 1.0));
}
`;

export const GLOW_COMBINE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_baseTex;
uniform sampler2D u_bloomTex;
uniform float u_intensity;
out vec4 fragColor;

void main() {
  vec4 base = texture(u_baseTex, v_uv);
  vec4 bloom = texture(u_bloomTex, v_uv) * u_intensity;
  // Glow extends outside original layer bounds with valid premultiplied alpha!
  vec3 outRGB = base.rgb + bloom.rgb;
  float glowLum = clamp(max(bloom.r, max(bloom.g, bloom.b)), 0.0, 1.0);
  float outA = clamp(base.a + glowLum * (1.0 - base.a) * 0.85, 0.0, 1.0);
  fragColor = vec4(outRGB, outA);
}
`;

export const DROP_SHADOW_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_baseTex;
uniform sampler2D u_blurredTex;
uniform vec2 u_offsetUV;
uniform vec3 u_shadowColor;
uniform float u_shadowOpacity;
out vec4 fragColor;

void main() {
  vec4 fg = texture(u_baseTex, v_uv);
  vec2 sUV = v_uv - u_offsetUV;
  float sA = 0.0;
  if (sUV.x >= 0.0 && sUV.x <= 1.0 && sUV.y >= 0.0 && sUV.y <= 1.0) {
    sA = texture(u_blurredTex, sUV).a * u_shadowOpacity;
  }
  vec4 sh = vec4(u_shadowColor * sA, sA);
  // Foreground over Drop Shadow (Drop Shadow extends outside original layer bounds!)
  fragColor = vec4(fg.rgb + sh.rgb * (1.0 - fg.a), fg.a + sh.a * (1.0 - fg.a));
}
`;

export const HSL_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_hueDeg;
uniform float u_satPct;
uniform float u_lightPct;
out vec4 fragColor;

vec3 rgb2hsl(vec3 c) {
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float l = (maxC + minC) * 0.5;
  float s = 0.0;
  float h = 0.0;
  if (maxC != minC) {
    float d = maxC - minC;
    s = l > 0.5 ? d / (2.0 - maxC - minC) : d / (maxC + minC);
    if (maxC == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    else if (maxC == c.g) h = (c.b - c.r) / d + 2.0;
    else h = (c.r - c.g) / d + 4.0;
    h /= 6.0;
  }
  return vec3(h, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  float h = hsl.x, s = hsl.y, l = hsl.z;
  if (s <= 0.0001) return vec3(l);
  float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s;
  float p = 2.0 * l - q;
  return vec3(
    hue2rgb(p, q, h + 1.0 / 3.0),
    hue2rgb(p, q, h),
    hue2rgb(p, q, h - 1.0 / 3.0)
  );
}

void main() {
  vec4 pm = texture(u_tex, v_uv);
  if (pm.a <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }
  vec3 rgb = clamp(pm.rgb / pm.a, 0.0, 1.0);
  vec3 hsl = rgb2hsl(rgb);
  hsl.x = fract(hsl.x + u_hueDeg / 360.0);
  hsl.y = clamp(hsl.y * (1.0 + u_satPct / 100.0), 0.0, 1.0);
  hsl.z = clamp(hsl.z + u_lightPct / 100.0, 0.0, 1.0);
  vec3 outRgb = hsl2rgb(hsl);
  fragColor = vec4(outRgb * pm.a, pm.a);
}
`;

export const MASK_APPLY_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_srcTex;
uniform sampler2D u_maskTex;
out vec4 fragColor;

void main() {
  vec4 src = texture(u_srcTex, v_uv);
  // Canvas2D mask texture Y is flipped relative to WebGL FBO Y unless flipped on upload; we upload UNPACK_FLIP_Y_WEBGL=true!
  float mA = texture(u_maskTex, v_uv).a;
  fragColor = src * mA;
}
`;

// Premultiplied-Alpha Correct Compositor with Track Mattes (Alpha/Luma + Inverted) & 5 Blend Modes!
export const COMPOSITE_BLEND_FS = `#version 300 es
precision highp float;
in vec2 v_uv;

uniform sampler2D u_dstTex;
uniform sampler2D u_srcTex;
uniform sampler2D u_matteTex;
uniform int u_matteMode;  // 0=none, 1=alpha, 2=alphaInv, 3=luma, 4=lumaInv
uniform int u_blendMode;  // 0=normal, 1=add, 2=screen, 3=multiply, 4=overlay
uniform float u_opacity;

out vec4 fragColor;

float overlayCh(float b, float s) {
  return b < 0.5 ? (2.0 * b * s) : (1.0 - 2.0 * (1.0 - b) * (1.0 - s));
}

void main() {
  vec4 dst = texture(u_dstTex, v_uv);
  vec4 src = texture(u_srcTex, v_uv);

  float matteFactor = 1.0;
  if (u_matteMode != 0) {
    vec4 m = texture(u_matteTex, v_uv);
    float luma = clamp(dot(m.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    if (u_matteMode == 1) matteFactor = m.a;
    else if (u_matteMode == 2) matteFactor = 1.0 - m.a;
    else if (u_matteMode == 3) matteFactor = luma;
    else if (u_matteMode == 4) matteFactor = 1.0 - luma;
  }

  src *= clamp(u_opacity * matteFactor, 0.0, 1.0);
  if (src.a <= 0.0001 && dot(src.rgb, vec3(1.0)) <= 0.0001) {
    fragColor = dst;
    return;
  }

  // Mode 0: Normal (Porter-Duff Source Over)
  if (u_blendMode == 0) {
    fragColor = vec4(src.rgb + dst.rgb * (1.0 - src.a), src.a + dst.a * (1.0 - src.a));
    return;
  }

  // Mode 1: Add (Linear Dodge / Additive Glow)
  if (u_blendMode == 1) {
    vec3 outRgb = dst.rgb + src.rgb;
    float outA = clamp(dst.a + src.a * (1.0 - dst.a), 0.0, 1.0);
    fragColor = vec4(outRgb, outA);
    return;
  }

  // Mode 2: Screen (premultiplied exact: src + dst - src * dst)
  if (u_blendMode == 2) {
    vec3 outRgb = clamp(src.rgb + dst.rgb - src.rgb * dst.rgb, 0.0, 1.0);
    float outA = src.a + dst.a * (1.0 - src.a);
    fragColor = vec4(outRgb, outA);
    return;
  }

  // Unpremultiply for Multiply & Overlay so transparent/semi-transparent backgrounds preserve exact color & alpha!
  vec3 Cs = src.a > 0.0005 ? clamp(src.rgb / src.a, 0.0, 1.0) : vec3(0.0);
  vec3 Cb = dst.a > 0.0005 ? clamp(dst.rgb / dst.a, 0.0, 1.0) : vec3(0.0);
  vec3 B = Cs;

  if (u_blendMode == 3) {
    // Multiply
    B = Cb * Cs;
  } else if (u_blendMode == 4) {
    // Overlay
    B = vec3(overlayCh(Cb.r, Cs.r), overlayCh(Cb.g, Cs.g), overlayCh(Cb.b, Cs.b));
  }

  // PDF/SVG/AE Standard Separable Blend Compositing Formula:
  vec3 outRgb = (1.0 - dst.a) * src.rgb + (1.0 - src.a) * dst.rgb + src.a * dst.a * B;
  float outA = src.a + dst.a * (1.0 - src.a);
  fragColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
}
`;

export const COPY_PRESENT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec3 u_bgColor;
uniform bool u_compositeOverBg;
uniform float u_weight;
out vec4 fragColor;

void main() {
  vec4 c = texture(u_tex, v_uv);
  if (u_compositeOverBg) {
    vec3 rgb = c.rgb + u_bgColor * (1.0 - c.a);
    fragColor = vec4(rgb * u_weight, u_weight);
  } else {
    fragColor = c * u_weight;
  }
}
`;
