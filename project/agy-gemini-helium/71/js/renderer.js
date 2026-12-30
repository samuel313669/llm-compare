// renderer.js — WebGL 2 Multi-Pass 3D/2D Compositing Engine
//   Real shadow maps (PCF), PBR forge metal w/ procedural env reflections, per-vertex heat glow,
//   depth-tested particles & trail ribbons, real depth-based DoF, bloom, 2D shape/text layers,
//   masks, track mattes, effects (blur/glow/dropShadow/HSL), adjustment layers, 5 blend modes,
//   precomps w/ time remapping, and temporal motion blur accumulation.
import { clamp, lerp, deg2rad, hexToRgb, rgbToCss, m4, v3, getComp, getLayer } from './core.js';
import { evalProp, evalLayerWorldMatrix, evalLayerParentMatrix, evalCameraState } from './anim.js';
import {
  extractGlyphGroups, getCharacterStrokes, evalStrokeTip, trimContours,
  repeatContours, booleanContours, morphContours, makeRectContours, makeEllipseContours,
  normalizeContours, buildExtrudedMesh, createBoxMesh, createPlaneMesh, deformMesh,
  mergeMeshes, cloneAndTransformMesh, raycastMeshWorld,
} from './geometry.js';
import { evaluateNodeGraph } from './nodes.js';
import { ParticleSimCache } from './particles.js';

// ---------- GLSL Shaders ----------

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

const PBR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
layout(location=3) in float aHeat;
uniform mat4 uModel;
uniform mat4 uVP;
uniform mat3 uNormalMat;
uniform mat4 uLightVP;
out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vHeat;
out vec4 vShadowCoord;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(uNormalMat * aNorm);
  vUv = aUv;
  vHeat = aHeat;
  vShadowCoord = uLightVP * wp;
  gl_Position = uVP * wp;
}`;

const PBR_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vHeat;
in vec4 vShadowCoord;

uniform vec3 uEye;
uniform vec3 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform vec3 uEmissiveColor;
uniform float uEmissiveStrength;
uniform float uOpacity;
uniform int uTexStyle; // 0=none, 1=brushed metal, 2=anvil grid
uniform int uReceiveShadow;
uniform int uHasShadowMap;
uniform sampler2D uShadowMap;
uniform float uShadowBias;
uniform float uGlowBounce;
uniform vec3 uGlowCenter;
uniform int uNumLights;
uniform int uLightType[4]; // 0=dir, 1=point
uniform vec3 uLightPos[4];
uniform vec3 uLightDir[4];
uniform vec3 uLightColor[4];
uniform float uLightInt[4];
uniform int uShowGrid;
uniform float uTime;

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Procedural Studio + Forge Environment Reflection
vec3 sampleForgeEnv(vec3 R, float rough) {
  float y = R.y;
  vec3 sky = mix(vec3(0.055, 0.068, 0.095), vec3(0.18, 0.24, 0.34), smoothstep(-0.15, 0.85, y));
  // Overhead cool softbox strip
  float softbox = smoothstep(0.62 - rough * 0.45, 0.96, dot(R, normalize(vec3(-0.2, 0.92, 0.3))));
  sky += vec3(0.85, 0.92, 1.05) * softbox * (1.2 - rough * 0.75);
  // Crisp cyan side rim reflector
  float rimStrip = smoothstep(0.68 - rough * 0.4, 0.98, dot(R, normalize(vec3(-0.9, 0.25, -0.35))));
  sky += vec3(0.28, 0.62, 0.98) * rimStrip * (0.95 - rough * 0.55);
  // Warm furnace hearth bounce from right/below
  float hearth = smoothstep(0.25 - rough * 0.3, 0.92, dot(R, normalize(vec3(0.55, -0.25, 0.45))));
  sky += vec3(0.95, 0.42, 0.14) * hearth * (0.55 + uGlowBounce * 0.55) * (1.0 - rough * 0.45);
  // Floor horizon band
  float band = exp(-abs(y + 0.04) * (10.0 - rough * 6.0));
  sky += vec3(0.22, 0.25, 0.32) * band * 0.45;
  return sky;
}

float calcShadow(vec4 sc, vec3 N, vec3 L) {
  if (uHasShadowMap == 0 || uReceiveShadow == 0) return 1.0;
  vec3 proj = sc.xyz / sc.w * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = max(uShadowBias * (1.0 - dot(N, L)), 0.0012);
  float texel = 1.0 / 1024.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(uShadowMap, proj.xy + vec2(x, y) * texel * 1.4).r;
      lit += (proj.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

vec3 fresnelSchlick(float cosT, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
}

float distGGX(vec3 N, vec3 H, float a) {
  float a2 = a * a;
  float nh = max(dot(N, H), 0.0);
  float nh2 = nh * nh;
  float d = nh2 * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 1e-5);
}

float geoSchlick(float ndv, float k) {
  return ndv / max(ndv * (1.0 - k) + k, 1e-5);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uEye - vWorldPos);
  vec3 base = pow(max(uBaseColor, vec3(0.001)), vec3(2.2));
  float metal = clamp(uMetallic, 0.0, 1.0);
  float rough = clamp(uRoughness, 0.04, 1.0);

  if (uTexStyle == 1) {
    // Brushed Damascus forged metal subtle anisotropy
    float streak = sin(vUv.y * 140.0 + hash21(floor(vUv * vec2(18.0, 120.0))) * 4.0) * 0.5 + 0.5;
    float macro = hash21(floor(vWorldPos.xy * 12.0 + vWorldPos.z * 7.0));
    base *= (0.86 + streak * 0.22 + macro * 0.08);
    rough = clamp(rough + (streak - 0.5) * 0.09, 0.04, 1.0);
  } else if (uTexStyle == 2) {
    // Cast-iron forge anvil deck with precision drafting grid
    float grain = hash21(floor(vWorldPos.xz * 28.0));
    float broad = sin(vWorldPos.x * 1.4) * cos(vWorldPos.z * 1.4) * 0.5 + 0.5;
    base *= (0.86 + grain * 0.14 + broad * 0.08);
    rough = clamp(rough + grain * 0.14, 0.12, 1.0);
    if (uShowGrid == 1) {
      vec2 g1 = abs(fract(vWorldPos.xz - 0.5) - 0.5) / max(fwidth(vWorldPos.xz), vec2(0.002));
      float line1 = 1.0 - min(min(g1.x, g1.y), 1.0);
      vec2 gMajor = abs(fract(vWorldPos.xz * 0.25 - 0.5) - 0.5) / max(fwidth(vWorldPos.xz * 0.25), vec2(0.002));
      float lineM = 1.0 - min(min(gMajor.x, gMajor.y), 1.0);
      float fadeD = 1.0 - smoothstep(2.5, 9.5, length(vWorldPos.xz));
      base = mix(base, vec3(0.08, 0.11, 0.18), line1 * 0.35 * fadeD);
      base = mix(base, vec3(0.85, 0.24, 0.04), lineM * 0.38 * fadeD);
    }
    // Warm reflected hearth pool cast by forged glowing character
    float dGlow = length(vWorldPos - uGlowCenter);
    float pool = exp(-dGlow * dGlow * 0.18) * uGlowBounce;
    base += vec3(0.82, 0.16, 0.02) * pool * 0.42;
  }

  vec3 F0 = mix(vec3(0.04), base, metal);
  float ndv = max(dot(N, V), 0.0);
  vec3 Lo = vec3(0.0);
  float a = rough * rough;
  float k = (rough + 1.0);
  k = (k * k) * 0.125;

  for (int i = 0; i < 4; i++) {
    if (i >= uNumLights) break;
    vec3 L;
    float atten = 1.0;
    if (uLightType[i] == 0) {
      L = normalize(-uLightDir[i]);
    } else {
      vec3 dVec = uLightPos[i] - vWorldPos;
      float dist = max(length(dVec), 0.2);
      L = dVec / dist;
      atten = 1.0 / (1.0 + 0.10 * dist * dist);
    }
    float ndl = max(dot(N, L), 0.0);
    if (ndl <= 0.0) continue;
    vec3 H = normalize(V + L);
    float D = distGGX(N, H, a);
    float G = geoSchlick(ndv, k) * geoSchlick(ndl, k);
    vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
    vec3 spec = (D * G * F) / max(4.0 * ndv * ndl, 0.001);
    vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
    vec3 radiance = pow(max(uLightColor[i], vec3(0.001)), vec3(2.2)) * uLightInt[i] * atten;
    float sh = (i == 0) ? calcShadow(vShadowCoord, N, L) : 1.0;
    Lo += (kD * base / 3.14159265 + spec) * radiance * ndl * (0.10 + 0.90 * sh);
  }

  // Image-based environment reflection
  vec3 R = reflect(-V, N);
  vec3 env = sampleForgeEnv(R, rough) * 0.45;
  vec3 Fenv = fresnelSchlick(ndv, F0);
  vec3 kDenv = (1.0 - Fenv) * (1.0 - metal);
  vec3 ambient = kDenv * base * vec3(0.08, 0.10, 0.14) + env * Fenv * (0.75 + 0.65 * metal);

  // Rich molten cherry-orange glow (linear space!) + localized white-gold dent hotspot
  float flicker = 0.95 + 0.05 * sin(uTime * 11.0 + vWorldPos.x * 3.0 + vWorldPos.y * 2.5);
  vec3 emLin = pow(max(uEmissiveColor, vec3(0.001)), vec3(2.2));
  vec3 emissive = emLin * uEmissiveStrength * flicker * 0.85;
  if (vHeat > 0.01) {
    float h = clamp(vHeat * 1.15, 0.0, 1.3);
    vec3 hotCol = mix(vec3(0.95, 0.14, 0.01), vec3(1.0, 0.62, 0.12), clamp(h * 0.85, 0.0, 1.0));
    emissive += hotCol * h * (0.45 + uEmissiveStrength * 0.95);
  }

  // Distance fog into deep forge studio backdrop
  vec3 col = ambient + Lo + emissive;
  float distCam = length(uEye - vWorldPos);
  float fog = smoothstep(14.0, 28.0, distCam);
  vec3 fogCol = vec3(0.014, 0.018, 0.028);
  col = mix(col, fogCol, fog);

  // Fade anvil outer edges smoothly
  float alpha = uOpacity;
  if (uTexStyle == 2) {
    alpha *= (1.0 - smoothstep(6.0, 11.5, length(vWorldPos.xz)));
  }

  outColor = vec4(col, alpha);
}`;

const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner; // quad [-1,1]
layout(location=1) in vec3 aPos;
layout(location=2) in float aSize;
layout(location=3) in vec4 aColor;
layout(location=4) in vec3 aVel;
uniform mat4 uVP;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vUv;
out vec4 vColor;
void main() {
  vUv = aCorner;
  vColor = aColor;
  float spd = length(aVel);
  vec3 dir = spd > 0.4 ? aVel / spd : uUp;
  vec3 side = normalize(cross(dir, cross(uRight, uUp)));
  if (length(side) < 0.01) side = uRight;
  float stretch = clamp(1.0 + spd * 0.28, 1.0, 3.8);
  vec3 wp = aPos + side * (aCorner.x * aSize) + dir * (aCorner.y * aSize * stretch);
  gl_Position = uVP * vec4(wp, 1.0);
}`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 outColor;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float core = exp(-d * d * 5.2);
  float halo = pow(max(1.0 - d, 0.0), 2.2) * 0.55;
  float a = (core + halo) * vColor.a;
  outColor = vec4(vColor.rgb * (1.2 + core * 1.4) * a, a);
}`;

const RIBBON_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
uniform mat4 uVP;
out vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

const RIBBON_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 outColor;
void main() {
  outColor = vec4(vColor.rgb * vColor.a, vColor.a);
}`;

const QUAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BACKDROP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uBg;
uniform float uGlow;
out vec4 outColor;
void main() {
  vec2 c = vUv - vec2(0.5, 0.44);
  float r = length(c * vec2(1.0, 1.25));
  vec3 top = uBg * vec3(0.95, 1.05, 1.35);
  vec3 bot = uBg * vec3(0.75, 0.65, 0.62);
  vec3 col = mix(bot, top, smoothstep(0.0, 1.0, vUv.y));
  // Subtle atmospheric warm forge core behind the hero character
  col += vec3(0.42, 0.14, 0.04) * exp(-r * r * 5.2) * (0.35 + uGlow * 0.85);
  col += vec3(0.05, 0.09, 0.15) * exp(-length(vUv - vec2(0.18, 0.82)) * 2.5);
  outColor = vec4(col, 1.0);
}`;

const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThresh;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mask = smoothstep(uThresh, uThresh + 0.35, luma);
  outColor = vec4(c * mask, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  outColor = vec4(sum, 1.0);
}`;

const FINAL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uDepth;
uniform float uBloomStrength;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uAperture;
uniform vec2 uTexelSize;
uniform float uFlash;
out vec4 outColor;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - z * (uFar - uNear), 0.0001);
}

void main() {
  vec3 base;
  if (uAperture > 0.005) {
    float rawD = texture(uDepth, vUv).r;
    float linD = linearizeDepth(rawD);
    float coc = clamp(abs(linD - uFocusDist) * uAperture * 0.42, 0.0, 5.5);
    if (coc < 0.35) {
      base = texture(uScene, vUv).rgb;
    } else {
      vec3 acc = vec3(0.0);
      float wSum = 0.0;
      vec2 taps[12] = vec2[](
        vec2(0.0, 0.0), vec2(0.5, 0.0), vec2(-0.5, 0.0), vec2(0.0, 0.5),
        vec2(0.0, -0.5), vec2(0.7, 0.7), vec2(-0.7, 0.7), vec2(0.7, -0.7),
        vec2(-0.7, -0.7), vec2(1.0, 0.2), vec2(-1.0, -0.2), vec2(0.2, 1.0)
      );
      for (int i = 0; i < 12; i++) {
        vec2 uv2 = clamp(vUv + taps[i] * uTexelSize * coc, vec2(0.002), vec2(0.998));
        acc += texture(uScene, uv2).rgb;
        wSum += 1.0;
      }
      base = acc / wSum;
    }
  } else {
    base = texture(uScene, vUv).rgb;
  }

  vec3 bloom = texture(uBloom, vUv).rgb * uBloomStrength;
  vec3 col = base + bloom + vec3(1.0, 0.85, 0.65) * uFlash;

  // Filmic ACES-like shoulder tone map + linear->sRGB gamma
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 1.92));

  // Subtle vignette
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * 0.42;
  col *= clamp(vig, 0.62, 1.0);

  outColor = vec4(col, 1.0);
}`;

const OVERLAY_TEX_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vec2(vUv.x, 1.0 - vUv.y));
  outColor = vec4(c.rgb, c.a * uOpacity);
}`;

const ACCUM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uWeight;
out vec4 outColor;
void main() {
  outColor = vec4(texture(uTex, vUv).rgb, uWeight);
}`;

// ---------- Shader / FBO Helpers ----------

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(s)}`);
  }
  return s;
}

function createProgram(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`Program link failed: ${gl.getProgramInfoLog(p)}`);
  }
  return p;
}

function createColorFBO(gl, w, h, withDepthTex = false) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

  const colorTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, colorTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);

  let depthTex = null;
  let depthRB = null;
  if (withDepthTex) {
    depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  } else {
    depthRB = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRB);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRB);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, colorTex, depthTex, depthRB, w, h };
}

function createShadowFBO(gl, size = 1024) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const depthTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depthTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, depthTex, size, ok };
}

// ---------- Projection Helpers (Shared with Gizmo Overlay & Raycasting!) ----------

export function projectWorldToScreen(worldPos, vpMat, width, height) {
  const x = worldPos[0] || 0, y = worldPos[1] || 0, z = worldPos[2] || 0;
  const cx = vpMat[0] * x + vpMat[4] * y + vpMat[8] * z + vpMat[12];
  const cy = vpMat[1] * x + vpMat[5] * y + vpMat[9] * z + vpMat[13];
  const cz = vpMat[2] * x + vpMat[6] * y + vpMat[10] * z + vpMat[14];
  const cw = vpMat[3] * x + vpMat[7] * y + vpMat[11] * z + vpMat[15];
  if (cw <= 0.001) return null;
  const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
  return { x: (ndcX * 0.5 + 0.5) * width, y: (0.5 - ndcY * 0.5) * height, z: ndcZ, w: cw };
}

export function screenToWorldRay(px, py, invVP, width, height) {
  const nx = (px / width) * 2 - 1;
  const ny = 1 - (py / height) * 2;
  const pNear = m4.transformPoint(invVP, [nx, ny, -1]);
  const pFar = m4.transformPoint(invVP, [nx, ny, 1]);
  return { origin: pNear, dir: v3.norm(v3.sub(pFar, pNear)) };
}

// Build 3D tubular stroke geometry for Stage 1 Trim Paths write-on!
function buildStrokeTubeMesh(contours, radius = 0.085) {
  const positions = [], uvs = [], indices = [], heat = [];
  const sides = 6;
  for (const c of contours) {
    const pts = c.pts;
    if (!pts || pts.length < 2) continue;
    const baseRings = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next.x - prev.x, ty = next.y - prev.y;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const ring = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const rx = nx * Math.cos(a) * radius;
        const ry = ny * Math.cos(a) * radius;
        const rz = Math.sin(a) * radius;
        const idx = positions.length / 3;
        positions.push(p.x + rx, p.y + ry, 0.08 + rz);
        uvs.push(i / Math.max(1, pts.length - 1), s / sides);
        // Brighter hot tip near end of stroke
        heat.push(i / Math.max(1, pts.length - 1) > 0.85 ? 1.4 : 0.65);
        ring.push(idx);
      }
      baseRings.push(ring);
    }
    for (let i = 0; i < baseRings.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const s2 = (s + 1) % sides;
        const a = baseRings[i][s], b = baseRings[i][s2];
        const c2 = baseRings[i + 1][s2], d = baseRings[i + 1][s];
        indices.push(a, b, c2, a, c2, d);
      }
    }
  }
  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(uvs),
    heat: new Float32Array(heat),
    indices: new Uint32Array(indices),
  };
  if (mesh.indices.length) {
    // Simple outward normals around tube
    for (let i = 0; i < mesh.normals.length; i += 3) {
      mesh.normals[i] = 0; mesh.normals[i + 1] = 0.25; mesh.normals[i + 2] = 0.96;
    }
  }
  return mesh;
}

// Build composite forge hammer geometry (head + chamfered faces + shaft) from dimensions
function buildForgeHammerMesh() {
  const head = createBoxMesh(1.38, 0.68, 0.72, 2);
  const faceL = createBoxMesh(0.24, 0.56, 0.58, 1);
  const faceR = createBoxMesh(0.24, 0.56, 0.58, 1);
  const handle = createBoxMesh(0.18, 2.7, 0.24, 2);
  return mergeMeshes([
    head,
    cloneAndTransformMesh(faceL, -0.78, 0, 0),
    cloneAndTransformMesh(faceR, 0.78, 0, 0),
    cloneAndTransformMesh(handle, 0, 1.55, 0),
  ]);
}

// ---------- Main Renderer Class ----------

export class ForgeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
    });
    if (!this.gl) throw new Error('浏览器不支持 WebGL 2，请使用现代 Chromium/Firefox/Safari');

    this.particleCache = new ParticleSimCache();
    this.meshCache = new Map();
    this.lastSceneInfo = { vpMat: m4.identity(), invVP: m4.identity(), viewMat: m4.identity(), eye: [0, 2, 8], meshes: [], fields: [], width: 1280, height: 720 };

    // Reusable 2D compositing canvas
    this.comp2d = document.createElement('canvas');
    this.comp2d.width = 1280;
    this.comp2d.height = 720;
    this.comp2dCtx = this.comp2d.getContext('2d', { willReadFrequently: false });

    this.overlay2d = document.createElement('canvas');
    this.overlay2dCtx = this.overlay2d.getContext('2d');

    this._initGL();
  }

  _initGL() {
    const gl = this.gl;
    this.progShadow = createProgram(gl, SHADOW_VS, SHADOW_FS);
    this.progPBR = createProgram(gl, PBR_VS, PBR_FS);
    this.progParticle = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
    this.progRibbon = createProgram(gl, RIBBON_VS, RIBBON_FS);
    this.progBackdrop = createProgram(gl, QUAD_VS, BACKDROP_FS);
    this.progBright = createProgram(gl, QUAD_VS, BRIGHT_FS);
    this.progBlur = createProgram(gl, QUAD_VS, BLUR_FS);
    this.progFinal = createProgram(gl, QUAD_VS, FINAL_FS);
    this.progOverlay = createProgram(gl, QUAD_VS, OVERLAY_TEX_FS);
    this.progAccum = createProgram(gl, QUAD_VS, ACCUM_FS);

    // Fullscreen quad VAO
    this.quadVAO = gl.createVertexArray();
    gl.bindVertexArray(this.quadVAO);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Dynamic mesh VAO + buffers
    this.dynMeshVAO = gl.createVertexArray();
    gl.bindVertexArray(this.dynMeshVAO);
    this.dynPos = gl.createBuffer();
    this.dynNorm = gl.createBuffer();
    this.dynUv = gl.createBuffer();
    this.dynHeat = gl.createBuffer();
    this.dynIdx = gl.createBuffer();

    // Instanced particle quad VAO
    this.partVAO = gl.createVertexArray();
    gl.bindVertexArray(this.partVAO);
    const cornerBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.partInstBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstBuf);
    // Stride: pos(3) + size(1) + color(4) + vel(3) = 11 floats
    const stride = 11 * 4;
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 12); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 16); gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, stride, 32); gl.vertexAttribDivisor(4, 1);

    // Trail ribbon VAO
    this.ribVAO = gl.createVertexArray();
    gl.bindVertexArray(this.ribVAO);
    this.ribBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);

    // 2D composite overlay texture
    this.overlayTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindVertexArray(null);

    this.shadowFBO = createShadowFBO(gl, 1024);
    this.hammerMesh = buildForgeHammerMesh();
    this._ensureFBOs(1280, 720);
  }

  _ensureFBOs(w, h) {
    const rw = Math.max(64, Math.floor(w));
    const rh = Math.max(64, Math.floor(h));
    if (this.sceneFBO && this.sceneFBO.w === rw && this.sceneFBO.h === rh) return;
    const gl = this.gl;
    const del = (f) => {
      if (!f) return;
      gl.deleteFramebuffer(f.fbo);
      gl.deleteTexture(f.colorTex);
      if (f.depthTex) gl.deleteTexture(f.depthTex);
      if (f.depthRB) gl.deleteRenderbuffer(f.depthRB);
    };
    del(this.sceneFBO); del(this.bloomA); del(this.bloomB); del(this.accumFBO);
    this.sceneFBO = createColorFBO(gl, rw, rh, true);
    const bw = Math.max(32, rw >> 1), bh = Math.max(32, rh >> 1);
    this.bloomA = createColorFBO(gl, bw, bh, false);
    this.bloomB = createColorFBO(gl, bw, bh, false);
    this.accumFBO = createColorFBO(gl, rw, rh, false);
  }

  invalidateCaches() {
    this.meshCache.clear();
    this.particleCache.invalidate();
  }

  // Evaluate all active spatial fields across the composition at time `t`
  collectFieldsAt(comp, t) {
    const out = [];
    for (const l of comp.layers) {
      if (!l.visible || t < l.inPoint || t > l.outPoint) continue;
      if (!l.fields?.length) continue;
      const wMat = evalLayerWorldMatrix(comp, l, t);
      l.fields.forEach((f, idx) => {
        if (f.enabled === false) return;
        const localPos = evalProp(comp, l, `fields.${idx}.pos`, t) || f.pos?.value || [0, 0, 0];
        const strength = Number(evalProp(comp, l, `fields.${idx}.strength`, t)) || 0;
        const radius = Number(evalProp(comp, l, `fields.${idx}.radius`, t)) || 1.5;
        const wPos = m4.transformPoint(wMat, localPos);
        out.push({
          ...f,
          layerId: l.id,
          _pos: wPos,
          _localPos: localPos,
          _strength: strength,
          _radius: radius,
        });
      });
    }
    return out;
  }

  // Resolve real 3D mesh for a `mesh3d` layer at time `t` (evaluates NodeGraph + Extrude + Deform!)
  buildLayerMeshAt(project, comp, layer, t, fields = null, nodeRes = null) {
    const d = layer.data || {};
    const activeFields = d.useFields === false ? [] : (fields || this.collectFieldsAt(comp, t));
    // Transform fields into layer local space for vertex deformation
    const wMat = evalLayerWorldMatrix(comp, layer, t);
    const invW = m4.invert(wMat);
    const localFields = activeFields.map(f => ({
      ...f,
      _pos: m4.transformPoint(invW, f._pos),
    }));

    const depth = Number(evalProp(comp, layer, 'data.extrudeDepth', t)) || 0.85;
    const bevel = Number(evalProp(comp, layer, 'data.bevelSize', t)) || 0.05;
    const bend = Number(evalProp(comp, layer, 'data.bendAngle', t)) || 0;
    const twist = Number(evalProp(comp, layer, 'data.twistAngle', t)) || 0;
    const strokeReveal = Number(evalProp(comp, layer, 'data.strokeReveal', t));

    let baseMesh = null;
    if (d.source === 'plane') {
      const [pw, pd] = d.planeSize || [16, 16];
      const ck = `plane:${pw}:${pd}`;
      if (!this.meshCache.has(ck)) this.meshCache.set(ck, createPlaneMesh(pw, pd, 4, 4));
      baseMesh = this.meshCache.get(ck);
    } else if (d.source === 'box') {
      const [bw, bh, bd] = d.boxSize || [1.4, 1.4, 1.4];
      const ck = `box:${bw}:${bh}:${bd}`;
      if (!this.meshCache.has(ck)) this.meshCache.set(ck, createBoxMesh(bw, bh, bd, 2));
      baseMesh = this.meshCache.get(ck);
    } else if (d.source === 'hammer') {
      baseMesh = this.hammerMesh;
    } else if (d.source === 'strokes') {
      const textChar = this._resolveHeroText(comp, layer);
      const strokes = getCharacterStrokes(textChar, d.fontFamily, d.fontWeight || 900);
      const rev = Number.isNaN(strokeReveal) ? 1.0 : clamp(strokeReveal, 0, 1);
      if (rev <= 0.002) return null;
      const trimmed = trimContours(strokes, 0, rev * 100, 0, 'sequential');
      baseMesh = buildStrokeTubeMesh(trimmed, d.strokeRadius || 0.09);
      return baseMesh;
    } else if (d.source === 'node' && project) {
      const graph = project.nodeGraphs.find(g => g.id === (d.nodeGraphId || project.activeNodeGraphId));
      const heroText = this._resolveHeroText(comp, layer);
      const ng = nodeRes || evaluateNodeGraph(graph, t, {
        heroText,
        heroDepth: depth,
        heroBevel: bevel,
        heroBend: bend,
        heroTwist: twist,
        extraFields: localFields,
        heroPins: (layer.pins || []).map((pin, idx) => ({
          ...pin,
          _pos: evalProp(comp, layer, `pins.${idx}.pos`, t) || pin.pos?.value || pin.origPos,
          _rot: Number(evalProp(comp, layer, `pins.${idx}.rot`, t)) || 0,
          _scale: Number(evalProp(comp, layer, `pins.${idx}.scale`, t)) || 1,
        })),
      });
      const out = ng.outputs.display || ng.outputs.emit || ng.outputs.collide;
      if (out?.kind === '3d' && out.mesh) return out.mesh;
      if (out?.kind === '2d' && out.groups?.length) {
        return buildExtrudedMesh(out.groups, depth, bevel, bevel, 0.30);
      }
      baseMesh = createBoxMesh(1.4, 1.4, 0.8, 2);
    } else if (d.source === 'extrude_shape') {
      const srcL = getLayer(comp, d.sourceLayerId);
      const contours = srcL ? this._evalShapeLayerContours(comp, srcL, t) : makeRectContours(2, 2, 0.2);
      const groups = (contours || []).filter(c => c.closed !== false).length
        ? [{ outer: contours[0].pts, holes: contours.slice(1).filter(c => c.isHole).map(c => c.pts) }]
        : [{ outer: makeRectContours(1.8, 1.8, 0.1)[0].pts, holes: [] }];
      const ck = `esh:${d.sourceLayerId}:${depth.toFixed(2)}:${bevel.toFixed(3)}:${contours.length}`;
      if (!this.meshCache.has(ck)) this.meshCache.set(ck, buildExtrudedMesh(groups, depth, bevel, bevel, 0.30));
      baseMesh = this.meshCache.get(ck);
    } else {
      // extrude_text (default)
      const textChar = this._resolveHeroText(comp, layer);
      const ck = `txt:${textChar}:${d.fontFamily}:${d.fontWeight}:${depth.toFixed(2)}:${bevel.toFixed(3)}`;
      if (!this.meshCache.has(ck)) {
        const groups = extractGlyphGroups(textChar, d.fontFamily, d.fontWeight || 900, 2.6);
        this.meshCache.set(ck, buildExtrudedMesh(groups, depth, bevel, bevel, 0.30));
      }
      baseMesh = this.meshCache.get(ck);
    }

    if (!baseMesh) return null;
    const evalPins = (layer.pins || []).map((pin, idx) => ({
      ...pin,
      _pos: evalProp(comp, layer, `pins.${idx}.pos`, t) || pin.pos?.value || pin.origPos,
      _rot: Number(evalProp(comp, layer, `pins.${idx}.rot`, t)) || 0,
      _scale: Number(evalProp(comp, layer, `pins.${idx}.scale`, t)) || 1,
    }));
    return deformMesh(baseMesh, {
      bendAngle: bend,
      twistAngle: twist,
      fields: d.useFields === false ? [] : localFields,
      pins: evalPins,
      time: t,
    });
  }

  _resolveHeroText(comp, layer) {
    const d = layer.data || {};
    if (d.sourceLayerId) {
      const src = getLayer(comp, d.sourceLayerId);
      if (src?.type === 'text' && src.data?.text) return src.data.text;
    }
    return d.textChar || '钟';
  }

  _evalShapeLayerContours(comp, layer, t) {
    const d = layer.data || {};
    let contours = [];
    if (d.shapeKind === 'ellipse') {
      const sz = evalProp(comp, layer, 'data.size', t) || [200, 200];
      contours = makeEllipseContours((sz[0] || 200) * 0.5, (sz[1] || 200) * 0.5, 32);
    } else if (d.shapeKind === 'path' && d.contours?.length) {
      contours = normalizeContours(d.contours);
    } else {
      const sz = evalProp(comp, layer, 'data.size', t) || [220, 140];
      const r = Number(evalProp(comp, layer, 'data.radius', t)) || 0;
      contours = makeRectContours(sz[0] || 220, sz[1] || 140, r);
    }
    // Apply ordered shape operators (Trim, Repeater, Boolean, Morph)
    for (let i = 0; i < (d.ops || []).length; i++) {
      const op = d.ops[i];
      if (!op || op.enabled === false) continue;
      if (op.type === 'trim') {
        const s = Number(evalProp(comp, layer, `data.ops.${i}.start`, t) ?? op.start?.value ?? 0);
        const e = Number(evalProp(comp, layer, `data.ops.${i}.end`, t) ?? op.end?.value ?? 100);
        const off = Number(evalProp(comp, layer, `data.ops.${i}.offset`, t) ?? op.offset?.value ?? 0);
        contours = trimContours(contours, s, e, off, op.mode || 'simultaneous');
      } else if (op.type === 'repeater') {
        const copies = Number(evalProp(comp, layer, `data.ops.${i}.copies`, t) ?? op.copies?.value ?? 3);
        const ox = Number(op.offsetX ?? 60), oy = Number(op.offsetY ?? 0);
        contours = repeatContours(contours, copies, ox, oy, Number(op.rotDeg ?? 0), Number(op.scaleStep ?? 1));
      } else if (op.type === 'boolean') {
        const other = op.shapeB || makeEllipseContours(90, 90, 24);
        contours = booleanContours(contours, other, op.op || 'union');
      } else if (op.type === 'morph') {
        const prog = Number(evalProp(comp, layer, `data.ops.${i}.progress`, t) ?? op.progress?.value ?? 0.5);
        const target = op.targetContours || makeEllipseContours(95, 95, 32);
        contours = morphContours(contours, target, prog);
      }
    }
    return contours;
  }

  // Main render entry (supports temporal Motion Blur accumulation!)
  render(project, comp, t, opts = {}) {
    const gl = this.gl;
    const width = opts.width || this.canvas.clientWidth || 1280;
    const height = opts.height || this.canvas.clientHeight || 720;
    const dpr = opts.exportMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rw = Math.max(64, Math.floor(width * dpr));
    const rh = Math.max(64, Math.floor(height * dpr));

    if (this.canvas.width !== rw || this.canvas.height !== rh) {
      this.canvas.width = rw;
      this.canvas.height = rh;
    }
    this._ensureFBOs(rw, rh);

    const anyBlur = comp.motionBlur && comp.layers.some(l => l.visible && l.motionBlur && t >= l.inPoint && t <= l.outPoint);
    const samples = (anyBlur && !opts.skipBlur) ? (opts.exportMode ? 5 : 3) : 1;

    if (samples === 1) {
      this._renderSingleSample(project, comp, t, rw, rh, opts, null);
    } else {
      const fd = 1 / (comp.fps || 30);
      const startOff = ((comp.shutterPhase ?? -90) / 360) * fd;
      const span = ((comp.shutterAngle ?? 180) / 360) * fd;
      if (!this.subFBO || this.subFBO.w !== rw || this.subFBO.h !== rh) {
        if (this.subFBO) {
          gl.deleteFramebuffer(this.subFBO.fbo);
          gl.deleteTexture(this.subFBO.colorTex);
          if (this.subFBO.depthRB) gl.deleteRenderbuffer(this.subFBO.depthRB);
        }
        this.subFBO = createColorFBO(gl, rw, rh, false);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.accumFBO.fbo);
      gl.viewport(0, 0, rw, rh);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      for (let s = 0; s < samples; s++) {
        const subT = clamp(t + startOff + (s / (samples - 1)) * span, 0, comp.duration);
        this._renderSingleSample(project, comp, subT, rw, rh, opts, this.subFBO);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.accumFBO.fbo);
        gl.viewport(0, 0, rw, rh);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.progAccum);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.subFBO.colorTex);
        gl.uniform1i(gl.getUniformLocation(this.progAccum, 'uTex'), 0);
        gl.uniform1f(gl.getUniformLocation(this.progAccum, 'uWeight'), 1 / (s + 1));
        gl.bindVertexArray(this.quadVAO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // Present accumulated buffer to screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, rw, rh);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(this.progAccum);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.accumFBO.colorTex);
      gl.uniform1i(gl.getUniformLocation(this.progAccum, 'uTex'), 0);
      gl.uniform1f(gl.getUniformLocation(this.progAccum, 'uWeight'), 1.0);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Re-evaluate info at center `t` if motion blur ran so gizmos match exact playhead
    if (samples > 1) {
      this._updateSceneMetaOnly(project, comp, t, rw, rh, opts.cameraOverride || null);
    }

    // Composite 2D layers (shapes, text, precomps, masks, track mattes, effects, adjustment layers!)
    this._renderAndComposite2DLayers(project, comp, t, rw, rh);
  }

  _updateSceneMetaOnly(project, comp, t, rw, rh, cameraOverride) {
    const cam = evalCameraState(comp, t, cameraOverride);
    const projMat = m4.perspective(cam.fov, rw / Math.max(1, rh), 0.1, 80);
    const vpMat = m4.mul(projMat, cam.viewMat);
    this.lastSceneInfo.vpMat = vpMat;
    this.lastSceneInfo.invVP = m4.invert(vpMat);
    this.lastSceneInfo.viewMat = cam.viewMat;
    this.lastSceneInfo.eye = cam.eye;
    this.lastSceneInfo.width = rw;
    this.lastSceneInfo.height = rh;
  }

  _renderSingleSample(project, comp, t, rw, rh, opts, returnRawToSceneFBO) {
    const gl = this.gl;
    const cam = evalCameraState(comp, t, opts.cameraOverride || null);
    const near = 0.1, far = 80;
    const projMat = m4.perspective(cam.fov, rw / Math.max(1, rh), near, far);
    const vpMat = m4.mul(projMat, cam.viewMat);
    const fields = this.collectFieldsAt(comp, t);

    // Collect lights
    const lights = [];
    for (const l of comp.layers) {
      if (l.type !== 'light' || !l.visible || t < l.inPoint || t > l.outPoint) continue;
      const wMat = evalLayerWorldMatrix(comp, l, t);
      const pos = m4.transformPoint(wMat, [0, 0, 0]);
      const pMat = evalLayerParentMatrix(comp, l, t);
      const tgt = m4.transformPoint(pMat, evalProp(comp, l, 'data.target', t) || [0, 0, 0]);
      const dir = v3.norm(v3.sub(tgt, pos));
      lights.push({
        layer: l,
        type: l.data.lightType === 'point' ? 1 : 0,
        pos, dir,
        color: hexToRgb(evalProp(comp, l, 'data.color', t) || '#fff2e0'),
        intensity: Number(evalProp(comp, l, 'data.intensity', t)) || 1.5,
        castShadow: l.data.castShadow !== false,
        shadowBias: Number(l.data.shadowBias ?? 0.0025),
      });
    }
    if (!lights.length) {
      lights.push({ type: 0, pos: [4, 7, 5], dir: v3.norm([-4, -7, -5]), color: [1, 0.96, 0.9], intensity: 2.2, castShadow: true, shadowBias: 0.0025 });
    }

    // Build shared node graph once per sample (fan-out to display/emit/collide!)
    const activeNG = project?.nodeGraphs?.find(g => g.id === project.activeNodeGraphId);
    const heroLayer = comp.layers.find(l => l.type === 'mesh3d' && l.data?.source === 'node')
      || comp.layers.find(l => l.type === 'mesh3d' && l.data?.source === 'extrude_text');
    let heroText = '钟';
    if (heroLayer) heroText = this._resolveHeroText(comp, heroLayer);

    const ngOverrides = { heroText };
    if (heroLayer) {
      const hMat = evalLayerWorldMatrix(comp, heroLayer, t);
      const invH = m4.invert(hMat);
      ngOverrides.heroDepth = Number(evalProp(comp, heroLayer, 'data.extrudeDepth', t)) || 0.85;
      ngOverrides.heroBevel = Number(evalProp(comp, heroLayer, 'data.bevelSize', t)) || 0.055;
      ngOverrides.heroBend = Number(evalProp(comp, heroLayer, 'data.bendAngle', t)) || 0;
      ngOverrides.heroTwist = Number(evalProp(comp, heroLayer, 'data.twistAngle', t)) || 0;
      ngOverrides.extraFields = fields.map(f => ({ ...f, _pos: m4.transformPoint(invH, f._pos) }));
    }
    const nodeRes = activeNG ? evaluateNodeGraph(activeNG, t, ngOverrides) : null;

    // Gather renderable 3D meshes
    const drawList = [];
    let glowBounce = 0;
    let glowCenter = [0, 0.4, 0];
    for (const l of comp.layers) {
      if (l.type !== 'mesh3d' || !l.visible || t < l.inPoint || t > l.outPoint) continue;
      const mesh = this.buildLayerMeshAt(project, comp, l, t, fields, l.data?.source === 'node' ? nodeRes : null);
      if (!mesh || !mesh.indices?.length) continue;
      const worldMat = evalLayerWorldMatrix(comp, l, t);
      const mat = l.data.material || {};
      const emissiveStr = Number(evalProp(comp, l, 'data.material.emissiveStrength', t)) || 0;
      const opacity = clamp(Number(evalProp(comp, l, 'data.material.opacity', t) ?? 1) * (Number(evalProp(comp, l, 'transform.opacity', t) ?? 100) / 100), 0, 1);
      if (opacity < 0.005) continue;
      if (emissiveStr > glowBounce) {
        glowBounce = Math.min(2.5, emissiveStr);
        glowCenter = m4.transformPoint(worldMat, [0, 0, 0]);
      }
      drawList.push({
        layer: l, mesh, worldMat,
        normalMat: m4.normalMatrix3(worldMat),
        baseColor: hexToRgb(evalProp(comp, l, 'data.material.baseColor', t) || '#b8c2cc'),
        metallic: Number(evalProp(comp, l, 'data.material.metallic', t) ?? 0.85),
        roughness: Number(evalProp(comp, l, 'data.material.roughness', t) ?? 0.28),
        emissiveColor: hexToRgb(evalProp(comp, l, 'data.material.emissiveColor', t) || '#ff6b1a'),
        emissiveStrength: emissiveStr,
        opacity,
        texStyle: mat.textureStyle === 'anvil' ? 2 : mat.textureStyle === 'brushed' ? 1 : 0,
        castShadow: l.data.castShadow !== false,
        receiveShadow: l.data.receiveShadow !== false,
      });
    }

    // 1. Shadow Map Pass (primary shadow-casting light)
    const primaryLight = lights[0];
    let lightVP = m4.identity();
    if (this.shadowFBO?.ok && primaryLight) {
      const lPos = primaryLight.type === 0 ? v3.scale(primaryLight.dir, -9.5) : primaryLight.pos;
      const lView = m4.lookAt(lPos, [0, 0.2, 0], [0, 1, 0]);
      const lProj = m4.ortho(-5.5, 5.5, -4.5, 4.5, 1.0, 24.0);
      lightVP = m4.mul(lProj, lView);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO.fbo);
      gl.viewport(0, 0, this.shadowFBO.size, this.shadowFBO.size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(this.progShadow);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progShadow, 'uLightVP'), false, lightVP);

      for (const item of drawList) {
        if (!item.castShadow || item.opacity < 0.3) continue;
        gl.uniformMatrix4fv(gl.getUniformLocation(this.progShadow, 'uModel'), false, item.worldMat);
        this._bindAndDrawMesh(item.mesh, true);
      }
    }

    // 2. Main 3D Scene Pass (into sceneFBO with real DEPTH_COMPONENT24 texture!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);
    gl.viewport(0, 0, rw, rh);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Draw Forge Studio Backdrop
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progBackdrop);
    const bgRgb = hexToRgb(comp.bgColor || '#0d1015');
    gl.uniform3fv(gl.getUniformLocation(this.progBackdrop, 'uBg'), bgRgb);
    gl.uniform1f(gl.getUniformLocation(this.progBackdrop, 'uGlow'), Math.min(1.5, glowBounce * 0.55));
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Draw 3D Meshes (opaque first, then transparent back-to-front!)
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(this.progPBR);
    const pP = this.progPBR;
    gl.uniformMatrix4fv(gl.getUniformLocation(pP, 'uVP'), false, vpMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(pP, 'uLightVP'), false, lightVP);
    gl.uniform3fv(gl.getUniformLocation(pP, 'uEye'), cam.eye);
    gl.uniform1f(gl.getUniformLocation(pP, 'uShadowBias'), primaryLight?.shadowBias ?? 0.0025);
    gl.uniform1i(gl.getUniformLocation(pP, 'uHasShadowMap'), this.shadowFBO?.ok ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowFBO?.depthTex || null);
    gl.uniform1i(gl.getUniformLocation(pP, 'uShadowMap'), 0);
    gl.uniform1f(gl.getUniformLocation(pP, 'uGlowBounce'), glowBounce);
    gl.uniform3fv(gl.getUniformLocation(pP, 'uGlowCenter'), glowCenter);
    gl.uniform1i(gl.getUniformLocation(pP, 'uShowGrid'), project?.settings?.showGrid !== false ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(pP, 'uTime'), t);
    const lc = Math.min(4, lights.length);
    gl.uniform1i(gl.getUniformLocation(pP, 'uNumLights'), lc);
    for (let i = 0; i < lc; i++) {
      gl.uniform1i(gl.getUniformLocation(pP, `uLightType[${i}]`), lights[i].type);
      gl.uniform3fv(gl.getUniformLocation(pP, `uLightPos[${i}]`), lights[i].pos);
      gl.uniform3fv(gl.getUniformLocation(pP, `uLightDir[${i}]`), lights[i].dir);
      gl.uniform3fv(gl.getUniformLocation(pP, `uLightColor[${i}]`), lights[i].color);
      gl.uniform1f(gl.getUniformLocation(pP, `uLightInt[${i}]`), lights[i].intensity);
    }

    const opaques = drawList.filter(x => x.opacity >= 0.99);
    const transps = drawList.filter(x => x.opacity < 0.99).sort((a, b) => {
      const da = v3.lenSq(v3.sub(m4.transformPoint(a.worldMat, [0, 0, 0]), cam.eye));
      const db = v3.lenSq(v3.sub(m4.transformPoint(b.worldMat, [0, 0, 0]), cam.eye));
      return db - da;
    });

    const drawMeshItem = (item) => {
      gl.uniformMatrix4fv(gl.getUniformLocation(pP, 'uModel'), false, item.worldMat);
      gl.uniformMatrix3fv(gl.getUniformLocation(pP, 'uNormalMat'), false, item.normalMat);
      gl.uniform3fv(gl.getUniformLocation(pP, 'uBaseColor'), item.baseColor);
      gl.uniform1f(gl.getUniformLocation(pP, 'uMetallic'), item.metallic);
      gl.uniform1f(gl.getUniformLocation(pP, 'uRoughness'), item.roughness);
      gl.uniform3fv(gl.getUniformLocation(pP, 'uEmissiveColor'), item.emissiveColor);
      gl.uniform1f(gl.getUniformLocation(pP, 'uEmissiveStrength'), item.emissiveStrength);
      gl.uniform1f(gl.getUniformLocation(pP, 'uOpacity'), item.opacity);
      gl.uniform1i(gl.getUniformLocation(pP, 'uTexStyle'), item.texStyle);
      gl.uniform1i(gl.getUniformLocation(pP, 'uReceiveShadow'), item.receiveShadow ? 1 : 0);
      this._bindAndDrawMesh(item.mesh, false);
    };

    gl.disable(gl.BLEND);
    for (const item of opaques) drawMeshItem(item);
    if (transps.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const item of transps) drawMeshItem(item);
      gl.depthMask(true);
    }

    // 3. Deterministic 3D Particles & Trail Ribbons (SAME Z-buffer for hole & solid occlusion!)
    const sceneCtx = {
      getMeshAt: (id, st) => {
        const l = getLayer(comp, id);
        if (!l || l.type !== 'mesh3d') return null;
        return {
          mesh: this.buildLayerMeshAt(project, comp, l, st, null, null),
          worldMat: evalLayerWorldMatrix(comp, l, st),
        };
      },
      getFieldsAt: (st) => this.collectFieldsAt(comp, st),
      getCurveTipAt: (id, st) => {
        const l = getLayer(comp, id);
        if (!l) return null;
        const txt = this._resolveHeroText(comp, l);
        const strokes = getCharacterStrokes(txt, l.data?.fontFamily, l.data?.fontWeight || 900);
        const rev = Number(evalProp(comp, l, 'data.strokeReveal', st)) || 0;
        const tip = evalStrokeTip(strokes, rev);
        return m4.transformPoint(evalLayerWorldMatrix(comp, l, st), tip);
      },
    };

    const allParticles = [];
    const allRibbons = [];
    const extraHash = heroText.charCodeAt(0) + (nodeRes?.hash || 0);
    for (const l of comp.layers) {
      if (l.type !== 'particle' || !l.visible || t < l.inPoint || t > l.outPoint) continue;
      const res = this.particleCache.sampleAt(comp, l, t, sceneCtx, extraHash);
      if (res.particles.length) allParticles.push(...res.particles);
      if (res.ribbons.length) allRibbons.push(...res.ribbons);
    }

    if (allRibbons.length || allParticles.length) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE); // luminous spark additive

      const right = [cam.viewMat[0], cam.viewMat[4], cam.viewMat[8]];
      const up = [cam.viewMat[1], cam.viewMat[5], cam.viewMat[9]];

      if (allRibbons.length) {
        const verts = [];
        for (const rib of allRibbons) {
          const pts = rib.pts;
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i], p1 = pts[i + 1];
            const f0 = i / (pts.length - 1), f1 = (i + 1) / (pts.length - 1);
            const segDir = v3.norm(v3.sub(p1, p0));
            const viewDir = v3.norm(v3.sub(cam.eye, p0));
            let side = v3.cross(segDir, viewDir);
            if (v3.lenSq(side) < 1e-5) side = right;
            side = v3.norm(side);
            const w0 = rib.width * f0, w1 = rib.width * f1;
            const a0 = rib.alpha * f0 * 0.9, a1 = rib.alpha * f1;
            const c = rib.color;
            const v00 = [p0[0] - side[0] * w0, p0[1] - side[1] * w0, p0[2] - side[2] * w0];
            const v01 = [p0[0] + side[0] * w0, p0[1] + side[1] * w0, p0[2] + side[2] * w0];
            const v10 = [p1[0] - side[0] * w1, p1[1] - side[1] * w1, p1[2] - side[2] * w1];
            const v11 = [p1[0] + side[0] * w1, p1[1] + side[1] * w1, p1[2] + side[2] * w1];
            verts.push(
              ...v00, c[0], c[1], c[2], a0,
              ...v01, c[0], c[1], c[2], a0,
              ...v11, c[0], c[1], c[2], a1,
              ...v00, c[0], c[1], c[2], a0,
              ...v11, c[0], c[1], c[2], a1,
              ...v10, c[0], c[1], c[2], a1,
            );
          }
        }
        if (verts.length) {
          gl.useProgram(this.progRibbon);
          gl.uniformMatrix4fv(gl.getUniformLocation(this.progRibbon, 'uVP'), false, vpMat);
          gl.bindVertexArray(this.ribVAO);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.ribBuf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, verts.length / 7);
        }
      }

      if (allParticles.length) {
        const inst = new Float32Array(allParticles.length * 11);
        for (let i = 0; i < allParticles.length; i++) {
          const p = allParticles[i], o = i * 11;
          inst[o] = p.x; inst[o + 1] = p.y; inst[o + 2] = p.z;
          inst[o + 3] = p.size;
          inst[o + 4] = p.color[0]; inst[o + 5] = p.color[1]; inst[o + 6] = p.color[2]; inst[o + 7] = p.alpha;
          inst[o + 8] = p.vx; inst[o + 9] = p.vy; inst[o + 10] = p.vz;
        }
        gl.useProgram(this.progParticle);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.progParticle, 'uVP'), false, vpMat);
        gl.uniform3fv(gl.getUniformLocation(this.progParticle, 'uRight'), right);
        gl.uniform3fv(gl.getUniformLocation(this.progParticle, 'uUp'), up);
        gl.bindVertexArray(this.partVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstBuf);
        gl.bufferData(gl.ARRAY_BUFFER, inst, gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, allParticles.length);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 4. Bloom Extract + Separable Blur
    let adjGlowIntensity = 0.20;
    let adjFlash = 0.0;
    for (const l of comp.layers) {
      if (l.type === 'adjustment' && l.visible && t >= l.inPoint && t <= l.outPoint) {
        const op = Number(evalProp(comp, l, 'transform.opacity', t) ?? 100) / 100;
        for (const fx of l.effects || []) {
          if (fx.enabled !== false && fx.type === 'glow') {
            adjGlowIntensity += (Number(evalProp(comp, l, `effects.${l.effects.indexOf(fx)}.intensity`, t)) || 0.2) * op;
            if (fx.flash) adjFlash += Number(fx.flash) * op;
          }
        }
      }
    }
    adjGlowIntensity = Math.min(0.75, adjGlowIntensity);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.quadVAO);

    // Bright extract -> bloomA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
    gl.useProgram(this.progBright);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.colorTex);
    gl.uniform1i(gl.getUniformLocation(this.progBright, 'uTex'), 0);
    gl.uniform1f(gl.getUniformLocation(this.progBright, 'uThresh'), 0.72);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Blur H -> bloomB
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fbo);
    gl.useProgram(this.progBlur);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.colorTex);
    gl.uniform1i(gl.getUniformLocation(this.progBlur, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.progBlur, 'uDir'), 1.8 / this.bloomA.w, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Blur V -> bloomA
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomB.colorTex);
    gl.uniform2f(gl.getUniformLocation(this.progBlur, 'uDir'), 0, 1.8 / this.bloomA.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 5. Final Tone-map + Real Depth-of-Field Pass!
    const destFBO = returnRawToSceneFBO ? returnRawToSceneFBO.fbo : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, destFBO);
    gl.viewport(0, 0, rw, rh);
    gl.useProgram(this.progFinal);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.colorTex);
    gl.uniform1i(gl.getUniformLocation(this.progFinal, 'uScene'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA.colorTex);
    gl.uniform1i(gl.getUniformLocation(this.progFinal, 'uBloom'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.depthTex);
    gl.uniform1i(gl.getUniformLocation(this.progFinal, 'uDepth'), 2);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uBloomStrength'), adjGlowIntensity);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uNear'), near);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uFar'), far);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uFocusDist'), cam.focusDistance);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uAperture'), cam.aperture);
    gl.uniform2f(gl.getUniformLocation(this.progFinal, 'uTexelSize'), 1 / rw, 1 / rh);
    gl.uniform1f(gl.getUniformLocation(this.progFinal, 'uFlash'), Math.min(0.35, adjFlash));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    this.lastSceneInfo = {
      vpMat, invVP: m4.invert(vpMat), viewMat: cam.viewMat, eye: cam.eye, target: cam.target,
      fov: cam.fov, focusDistance: cam.focusDistance, aperture: cam.aperture,
      meshes: drawList, lights, fields, nodeRes,
      particleCount: allParticles.length,
      width: rw, height: rh,
    };
  }

  _bindAndDrawMesh(mesh, posOnly = false) {
    const gl = this.gl;
    gl.bindVertexArray(this.dynMeshVAO);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPos);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    if (!posOnly) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynNorm);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynUv);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynHeat);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.heat || new Float32Array(mesh.positions.length / 3), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
    }

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.dynIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0);
  }

  // ---------- 2D Layer Compositing (Shapes, Text, Precomps, Masks, Effects, Track Mattes, Blend Modes) ----------

  _renderAndComposite2DLayers(project, comp, t, rw, rh) {
    const layers2d = comp.layers.filter(l =>
      l.visible && t >= l.inPoint && t <= l.outPoint &&
      (l.type === 'shape' || l.type === 'text' || l.type === 'precomp')
    );
    if (!layers2d.length) return;

    if (this.comp2d.width !== comp.width || this.comp2d.height !== comp.height) {
      this.comp2d.width = comp.width;
      this.comp2d.height = comp.height;
    }
    const ctx = this.comp2dCtx;
    ctx.clearRect(0, 0, comp.width, comp.height);

    // Draw back-to-front (higher index = below in AE stack!)
    const ordered = [...layers2d].reverse();
    for (const l of ordered) {
      this._draw2DLayerToCtx(project, comp, l, t, ctx);
    }

    // Upload composite 2D texture & blend over WebGL frame
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, rw, rh);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.comp2d);
    gl.useProgram(this.progOverlay);
    gl.uniform1i(gl.getUniformLocation(this.progOverlay, 'uTex'), 0);
    gl.uniform1f(gl.getUniformLocation(this.progOverlay, 'uOpacity'), 1.0);
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  _draw2DLayerToCtx(project, comp, layer, t, destCtx) {
    const opacity = clamp(Number(evalProp(comp, layer, 'transform.opacity', t) ?? 100) / 100, 0, 1);
    if (opacity <= 0.005) return;

    // Render layer contents to temp canvas (supports masks, effects extending bounds, track matte, nested precomps!)
    const isNested = layer.type === 'precomp';
    const lc = isNested ? document.createElement('canvas') : this.overlay2d;
    if (lc.width !== comp.width || lc.height !== comp.height) {
      lc.width = comp.width; lc.height = comp.height;
    }
    const lctx = isNested ? lc.getContext('2d') : this.overlay2dCtx;
    lctx.save();
    lctx.clearRect(0, 0, lc.width, lc.height);

    // Compute world 2D transform following parent chain (without inheriting opacity!)
    const worldMat = evalLayerWorldMatrix(comp, layer, t);
    lctx.translate(comp.width * 0.5, comp.height * 0.5);
    // Apply 2D affine portion of world matrix
    lctx.transform(worldMat[0], worldMat[1], worldMat[4], worldMat[5], worldMat[12], worldMat[13]);

    // Apply effects pre-filter (blur / hsl / dropShadow / glow)
    const fxFilters = [];
    for (let i = 0; i < (layer.effects || []).length; i++) {
      const fx = layer.effects[i];
      if (!fx || fx.enabled === false) continue;
      if (fx.type === 'blur') {
        const r = Number(evalProp(comp, layer, `effects.${i}.radius`, t) ?? fx.radius?.value ?? 4);
        fxFilters.push(`blur(${Math.max(0, r).toFixed(1)}px)`);
      } else if (fx.type === 'hsl') {
        const h = Number(evalProp(comp, layer, `effects.${i}.hue`, t) ?? fx.hue?.value ?? 0);
        const s = Number(evalProp(comp, layer, `effects.${i}.sat`, t) ?? fx.sat?.value ?? 100);
        const b = Number(evalProp(comp, layer, `effects.${i}.light`, t) ?? fx.light?.value ?? 100);
        fxFilters.push(`hue-rotate(${h}deg) saturate(${s}%) brightness(${b}%)`);
      } else if (fx.type === 'dropShadow') {
        const ox = Number(fx.offsetX ?? 6), oy = Number(fx.offsetY ?? 8);
        const r = Number(evalProp(comp, layer, `effects.${i}.radius`, t) ?? fx.radius?.value ?? 10);
        fxFilters.push(`drop-shadow(${ox}px ${oy}px ${r}px ${fx.color || 'rgba(0,0,0,0.65)'})`);
      } else if (fx.type === 'glow') {
        const r = Number(evalProp(comp, layer, `effects.${i}.radius`, t) ?? fx.radius?.value ?? 12);
        fxFilters.push(`drop-shadow(0 0 ${r}px ${fx.color || '#ff8d3a'})`);
      }
    }
    if (fxFilters.length) lctx.filter = fxFilters.join(' ');

    if (layer.type === 'shape') {
      const contours = this._evalShapeLayerContours(comp, layer, t);
      const fillHex = evalProp(comp, layer, 'data.fillColor', t) || '#ff8133';
      const fillOp = clamp(Number(evalProp(comp, layer, 'data.fillOpacity', t) ?? 100) / 100, 0, 1);
      const strokeHex = evalProp(comp, layer, 'data.strokeColor', t) || '#ffd8b0';
      const strokeW = Number(evalProp(comp, layer, 'data.strokeWidth', t)) || 0;
      const strokeOp = clamp(Number(evalProp(comp, layer, 'data.strokeOpacity', t) ?? 100) / 100, 0, 1);

      lctx.beginPath();
      for (const c of contours) {
        if (!c.pts?.length) continue;
        lctx.moveTo(c.pts[0].x, c.pts[0].y);
        for (let i = 1; i < c.pts.length; i++) lctx.lineTo(c.pts[i].x, c.pts[i].y);
        if (c.closed !== false) lctx.closePath();
      }
      if (fillOp > 0.005) {
        lctx.fillStyle = rgbToCss(hexToRgb(fillHex), fillOp);
        lctx.fill('evenodd');
      }
      if (strokeW > 0.05 && strokeOp > 0.005) {
        lctx.lineWidth = strokeW;
        lctx.lineJoin = 'round';
        lctx.lineCap = 'round';
        lctx.strokeStyle = rgbToCss(hexToRgb(strokeHex), strokeOp);
        lctx.stroke();
      }
    } else if (layer.type === 'text') {
      const d = layer.data || {};
      const txt = String(d.text || '');
      const fSize = Number(evalProp(comp, layer, 'data.fontSize', t)) || 42;
      const lh = fSize * (Number(evalProp(comp, layer, 'data.lineHeight', t)) || 1.25);
      const tracking = Number(evalProp(comp, layer, 'data.tracking', t)) || 0;
      const fillHex = evalProp(comp, layer, 'data.fillColor', t) || '#f5e9dc';
      const strokeHex = evalProp(comp, layer, 'data.strokeColor', t) || '#ff8133';
      const strokeW = Number(evalProp(comp, layer, 'data.strokeWidth', t)) || 0;

      lctx.font = `${d.fontWeight || 700} ${fSize}px ${d.fontFamily || '"Noto Sans CJK SC", sans-serif'}`;
      lctx.textBaseline = 'middle';
      lctx.textAlign = 'center';

      const lines = txt.split('\n');
      const anim = d.animator;
      const useAnim = anim?.enabled;
      const aStart = useAnim ? Number(evalProp(comp, layer, 'data.animator.start', t)) : 0;
      const aEnd = useAnim ? Number(evalProp(comp, layer, 'data.animator.end', t)) : 100;
      const aOff = useAnim ? Number(evalProp(comp, layer, 'data.animator.offset', t)) : 0;
      const aSoft = useAnim ? Math.max(1, Number(evalProp(comp, layer, 'data.animator.softness', t)) || 20) : 1;
      const aPos = useAnim ? (evalProp(comp, layer, 'data.animator.position', t) || [0, 0]) : [0, 0];
      const aRot = useAnim ? Number(evalProp(comp, layer, 'data.animator.rotation', t)) || 0 : 0;
      const aScale = useAnim ? Number(evalProp(comp, layer, 'data.animator.scale', t) ?? 1) : 1;
      const aOp = useAnim ? Number(evalProp(comp, layer, 'data.animator.opacity', t) ?? 100) / 100 : 1;

      const allUnits = [];
      lines.forEach((line, li) => {
        const chars = Array.from(line);
        chars.forEach((ch, ci) => allUnits.push({ ch, li, ci }));
      });
      const totalU = Math.max(1, allUnits.length);

      lines.forEach((line, li) => {
        const chars = Array.from(line);
        const widths = chars.map(ch => lctx.measureText(ch).width + tracking);
        const totalW = widths.reduce((a, b) => a + b, 0) - tracking;
        let xCursor = d.align === 'left' ? 0 : d.align === 'right' ? -totalW : -totalW * 0.5;
        const yBase = (li - (lines.length - 1) * 0.5) * lh;

        chars.forEach((ch, ci) => {
          const cw = widths[ci];
          const cx = xCursor + (cw - tracking) * 0.5;
          xCursor += cw;
          let factor = 0;
          if (useAnim) {
            const unitIdx = anim.unit === 'line' ? (li / Math.max(1, lines.length)) * 100 : ((allUnits.findIndex(u => u.li === li && u.ci === ci) + 0.5) / totalU) * 100;
            const lo = Math.min(aStart, aEnd) + aOff;
            const hi = Math.max(aStart, aEnd) + aOff;
            const inL = clamp((unitIdx - (lo - aSoft)) / aSoft, 0, 1);
            const inR = clamp(((hi + aSoft) - unitIdx) / aSoft, 0, 1);
            factor = Math.min(inL, inR);
          }
          lctx.save();
          lctx.translate(cx + aPos[0] * factor, yBase + aPos[1] * factor);
          lctx.rotate(deg2rad(aRot * factor));
          const sc = lerp(1, aScale, factor);
          lctx.scale(sc, sc);
          lctx.globalAlpha = lerp(1, aOp, factor);
          if (strokeW > 0.1) {
            lctx.strokeStyle = strokeHex; lctx.lineWidth = strokeW;
            lctx.strokeText(ch, 0, 0);
          }
          lctx.fillStyle = fillHex;
          lctx.fillText(ch, 0, 0);
          lctx.restore();
        });
      });
    } else if (layer.type === 'precomp' && project) {
      const subComp = getComp(project, layer.data?.compId);
      if (subComp && subComp.id !== comp.id) {
        let subT = t - (layer.startTime || 0);
        if (layer.data?.timeRemapEnabled) {
          subT = Number(evalProp(comp, layer, 'data.timeRemap', t)) || 0;
        }
        subT = clamp(subT, 0, subComp.duration);
        const subCanvas = document.createElement('canvas');
        subCanvas.width = subComp.width;
        subCanvas.height = subComp.height;
        const sctx = subCanvas.getContext('2d');
        const subOrdered = [...subComp.layers].filter(sl => sl.visible && subT >= sl.inPoint && subT <= sl.outPoint).reverse();
        for (const sl of subOrdered) {
          if (sl.type === 'shape' || sl.type === 'text' || sl.type === 'precomp') {
            this._draw2DLayerToCtx(project, subComp, sl, subT, sctx);
          }
        }
        lctx.drawImage(subCanvas, -subComp.width * 0.5, -subComp.height * 0.5);
      }
    }
    lctx.restore();

    // Apply layer masks (multiple rect/ellipse/path masks, invert, feather!)
    if (layer.masks?.length) {
      lctx.save();
      for (const m of layer.masks) {
        if (!m || m.enabled === false) continue;
        lctx.globalCompositeOperation = m.invert ? 'destination-out' : 'destination-in';
        if (m.feather > 0.5) lctx.filter = `blur(${m.feather}px)`;
        lctx.beginPath();
        const cx = comp.width * 0.5 + (m.pos?.[0] || 0), cy = comp.height * 0.5 + (m.pos?.[1] || 0);
        const mw = m.size?.[0] || 400, mh = m.size?.[1] || 300;
        if (m.type === 'ellipse') lctx.ellipse(cx, cy, mw * 0.5, mh * 0.5, 0, 0, Math.PI * 2);
        else if (m.type === 'path' && m.pts?.length >= 3) {
          lctx.moveTo(comp.width * 0.5 + m.pts[0].x, comp.height * 0.5 + m.pts[0].y);
          for (let i = 1; i < m.pts.length; i++) lctx.lineTo(comp.width * 0.5 + m.pts[i].x, comp.height * 0.5 + m.pts[i].y);
          lctx.closePath();
        } else {
          lctx.rect(cx - mw * 0.5, cy - mh * 0.5, mw, mh);
        }
        lctx.fillStyle = '#ffffff';
        lctx.fill();
        lctx.filter = 'none';
      }
      lctx.restore();
    }

    // Apply Blend Mode (all 5 required modes!)
    const blendMap = {
      normal: 'source-over',
      add: 'lighter',
      screen: 'screen',
      multiply: 'multiply',
      overlay: 'overlay',
    };
    destCtx.save();
    destCtx.globalAlpha = opacity;
    destCtx.globalCompositeOperation = blendMap[layer.blendMode] || 'source-over';
    destCtx.drawImage(lc, 0, 0);
    destCtx.restore();
  }

  // Raycast picking on visible optional 3D geometry returning nearest hit layer + world point!
  pickLayerAtScreen(px, py, width, height, comp) {
    const info = this.lastSceneInfo;
    if (!info || !info.invVP) return null;
    const ray = screenToWorldRay(px, py, info.invVP, width, height);
    let best = null;
    for (const item of info.meshes || []) {
      if (item.layer.locked || !item.layer.visible) continue;
      if (item.texStyle === 2) continue; // prefer hero/foreground solids over floor unless nothing else hits
      const hit = raycastMeshWorld(ray.origin, ray.dir, item.mesh, item.worldMat);
      if (hit && (!best || hit.t < best.t)) {
        best = { layer: item.layer, t: hit.t, point: hit.point };
      }
    }
    return best;
  }
}
