// 全作 GLSL ES 3.00 着色器
// 约定：所有 3D 场景渲染到 RGBA16F HDR 帧缓冲，最后经 PostStack 统一泛光与色调映射

export const VOXEL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in float aMat;
layout(location=4) in float aAO;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vColor;
out float vMat;
out float vAO;
out vec3 vLocalPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor;
  vMat = aMat;
  vAO = aAO;
  vLocalPos = aPos;
  gl_Position = uViewProj * wp;
}`;

export const VOXEL_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vColor;
in float vMat;
in float vAO;
in vec3 vLocalPos;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform float uEmitScale;
uniform float uEmissivePulse;
uniform float uHeat;
uniform float uShieldWrap;
uniform float uAlpha;
uniform float uRimColorMix;
uniform int uNumLights;
uniform vec4 uLightPos[16];
uniform vec4 uLightColor[16];
out vec4 outColor;

void main() {
  vec3 albedo = pow(max(vColor.rgb, vec3(0.0)), vec3(2.2));
  float emit = vColor.a;
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float mat = vMat;
  float rough = 0.62;
  float metal = 0.12;
  float spec = 0.16;
  if (mat > 0.5 && mat < 1.5) { rough = 0.30; metal = 0.62; spec = 0.62; }
  else if (mat > 1.5) { rough = 0.96; metal = 0.0; spec = 0.015; }

  float ao = vAO;
  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N, L), 0.0);
  float wrap = clamp((dot(N, L) + 0.32) / 1.32, 0.0, 1.0);
  vec3 sun = uSunColor * (mix(ndl, wrap, 0.45) * (0.4 + 0.6 * ao));
  vec3 amb = mix(uGroundColor, uSkyColor, 0.5 + 0.5 * N.y) * (0.5 + 0.5 * ao);
  vec3 H = normalize(L + V);
  float sp = pow(max(dot(N, H), 0.0), mix(180.0, 14.0, rough)) * spec * (0.35 + 0.65 * ndl);
  vec3 lit = albedo * (sun + amb) + uSunColor * sp * (0.55 + 0.45 * metal);

  // 动态点光源（最多 16 个）
  for (int i = 0; i < 16; i++) {
    if (i >= uNumLights) break;
    vec3 dv = uLightPos[i].xyz - vWorldPos;
    float dist = length(dv);
    float rad = uLightPos[i].w;
    float x = clamp(1.0 - dist / max(rad, 0.001), 0.0, 1.0);
    float att = x * x;
    vec3 ld = dv / max(dist, 0.001);
    float nl = max(dot(N, ld), 0.0) * 0.82 + 0.18;
    vec3 lc = uLightColor[i].rgb * uLightColor[i].w;
    lit += albedo * lc * att * nl * (0.5 + 0.5 * ao);
    vec3 Hl = normalize(ld + V);
    float spl = pow(max(dot(N, Hl), 0.0), mix(70.0, 8.0, rough)) * spec * att;
    lit += lc * spl * 0.35;
  }

  // 自发光体素
  float flick = 1.0 + uEmissivePulse * (0.16 * sin(uTime * 1.9 + vLocalPos.x * 0.085 + vLocalPos.y * 0.06 + vLocalPos.z * 0.07) + 0.07 * sin(uTime * 4.7 + vLocalPos.z * 0.11));
  vec3 emissive = albedo * emit * 6.0 * uEmitScale * flick * uHeat;

  // 护盾/环境边缘反光
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  lit += mix(vec3(0.55, 0.72, 0.88), vec3(0.24, 0.78, 1.0), uRimColorMix) * fres * uShieldWrap * 0.6;

  vec3 col = lit + emissive;
  float dist = length(uCamPos - vWorldPos);
  float fog = 1.0 - exp(-uFogDensity * dist);
  col = mix(col, uFogColor, clamp(fog, 0.0, 0.92));
  outColor = vec4(col, uAlpha);
}`;

// ---------------- 全屏背景：星野、星云、主光天体与行星弧面 ----------------
export const BG_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uPlanetDir;
uniform float uBgGain;
uniform float uNebulaGain;
out vec4 outColor;

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i), n100 = hash13(i + vec3(1,0,0));
  float n010 = hash13(i + vec3(0,1,0)), n110 = hash13(i + vec3(1,1,0));
  float n001 = hash13(i + vec3(0,0,1)), n101 = hash13(i + vec3(1,0,1));
  float n011 = hash13(i + vec3(0,1,1)), n111 = hash13(i + vec3(1,1,1));
  float x00 = mix(n000, n100, u.x), x10 = mix(n010, n110, u.x);
  float x01 = mix(n001, n101, u.x), x11 = mix(n011, n111, u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    n += a; a *= 0.5; p = p * 2.03 + vec3(17.1, 3.7, 9.2);
  }
  return s / n;
}

vec3 starColor(float h) {
  vec3 c1 = vec3(0.62, 0.78, 1.0);
  vec3 c2 = vec3(1.0, 0.92, 0.78);
  vec3 c3 = vec3(1.0, 0.66, 0.36);
  vec3 c4 = vec3(0.78, 0.9, 1.0);
  if (h < 0.3) return c1;
  if (h < 0.65) return c2;
  if (h < 0.85) return c3;
  return c4;
}

float starLayer(vec2 uv, float face, float seed, float scale, float density, float size, float time) {
  vec2 g = uv * scale;
  vec2 id = floor(g);
  vec2 f = fract(g);
  float rnd = hash13(vec3(id, face * 13.7 + seed));
  if (rnd > density) return 0.0;
  vec2 sp = vec2(hash13(vec3(id + 1.1, face + seed)), hash13(vec3(id + 3.7, face + seed + 5.0)));
  sp = sp * 0.7 + 0.15;
  float d = length(f - sp);
  float bright = pow(hash13(vec3(id + 7.3, face + seed + 9.0)), 3.0);
  float tw = 0.78 + 0.22 * sin(time * (1.0 + 3.0 * bright) + rnd * 91.0);
  float s = smoothstep(size, 0.0, d);
  return s * s * (0.25 + 0.75 * bright) * tw;
}

vec3 starField(vec3 d, float time) {
  vec3 ad = abs(d);
  vec2 uv; float face;
  if (ad.x >= ad.y && ad.x >= ad.z) { uv = d.yz / ad.x; face = d.x > 0.0 ? 1.0 : 2.0; }
  else if (ad.y >= ad.z) { uv = d.xz / ad.y; face = d.y > 0.0 ? 3.0 : 4.0; }
  else { uv = d.xy / ad.z; face = d.z > 0.0 ? 5.0 : 6.0; }
  vec3 col = vec3(0.0);
  // 银河带：沿大圆密集的细碎星尘
  vec3 bandN = normalize(vec3(0.32, 0.86, -0.38));
  float band = exp(-pow(dot(d, bandN) / 0.26, 2.0));
  float bandNoise = 0.55 + 0.45 * fbm(d * 5.0 + 2.0);
  float bandMask = band * bandNoise;

  float layers[4];
  layers[0] = 30.0; layers[1] = 62.0; layers[2] = 128.0; layers[3] = 235.0;
  for (int i = 0; i < 4; i++) {
    float sc = layers[i];
    float dens = i == 0 ? 0.34 : (i == 1 ? 0.30 : (i == 2 ? 0.25 : 0.20));
    float sz = i == 0 ? 0.050 : (i == 1 ? 0.068 : (i == 2 ? 0.084 : 0.10));
    float seed = float(i) * 17.0 + 2.0;
    // 主星层
    vec2 g = uv * sc; vec2 id = floor(g); vec2 f = fract(g);
    float rnd = hash13(vec3(id, face * 13.7 + seed));
    float thresh = 1.0 - dens * (0.55 + 0.45 * bandMask);
    if (rnd > thresh) {
      vec2 sp = vec2(hash13(vec3(id + 1.1, face + seed)), hash13(vec3(id + 3.7, face + seed + 5.0)));
      sp = sp * 0.7 + 0.15;
      float dd = length(f - sp);
      float bright = pow(hash13(vec3(id + 7.3, face + seed + 9.0)), i == 0 ? 2.0 : 3.4);
      float tw = 0.76 + 0.24 * sin(time * (1.2 + 3.2 * bright) + rnd * 91.0);
      float s = smoothstep(sz, 0.0, dd);
      float glow = exp(-dd * dd / (sz * sz * 0.35));
      float amp = (i == 0 ? 4.2 : (i == 1 ? 2.3 : (i == 2 ? 1.2 : 0.7)));
      vec3 sc3 = starColor(hash13(vec3(id + 11.9, face + seed + 3.0)));
      col += sc3 * (s * s * 1.6 + glow * 0.55) * (0.2 + 0.8 * bright) * tw * amp;
    }
  }
  return col;
}

vec3 nebulaColor(vec3 d, vec3 sunDir) {
  vec3 q = d * 2.6;
  vec3 warp = vec3(fbm(q + 1.7), fbm(q + 8.3), fbm(q + 4.1)) - 0.5;
  float c1 = fbm(q * 1.2 + warp * 1.9 + vec3(3.0, 1.0, 7.0));
  float c2 = fbm(q * 2.3 - warp * 1.4 + vec3(11.0, 5.0, 2.0));
  float c3 = fbm(d * 1.1 + warp * 0.8 + vec3(21.0, 13.0, 9.0));
  float clouds = smoothstep(0.42, 0.82, c1 * 0.65 + c2 * 0.35);
  vec3 deep = vec3(0.012, 0.045, 0.085);
  vec3 teal = vec3(0.03, 0.16, 0.22);
  vec3 indigo = vec3(0.09, 0.055, 0.22);
  vec3 magenta = vec3(0.22, 0.07, 0.16);
  vec3 warm = vec3(0.42, 0.19, 0.06);
  vec3 col = mix(deep, teal, smoothstep(0.35, 0.7, c2));
  col = mix(col, indigo, smoothstep(0.45, 0.85, c3) * 0.75);
  col = mix(col, magenta, smoothstep(0.62, 0.9, c2 * 0.6 + c3 * 0.5) * 0.5);
  float sunGlow = pow(max(dot(d, sunDir), 0.0), 2.2);
  col = mix(col, warm, sunGlow * 0.55 * smoothstep(0.3, 0.75, c1));
  return col * clouds;
}

vec3 planetShade(vec3 d, vec3 planetDir, vec3 sunDir) {
  float D = 9.2;
  vec3 C = planetDir * D;
  float R = 2.1;
  float b = dot(d, C);
  float disc = b * b - dot(C, C) + R * R;
  vec3 base = vec3(0.0);
  if (disc > 0.0) {
    float t = b - sqrt(disc);
    if (t > 0.0) {
      vec3 P = d * t;
      vec3 N = normalize(P - C);
      float ndl = dot(N, sunDir);
      float lit = smoothstep(-0.12, 0.5, ndl);
      float bands = fbm(vec3(N.x * 2.2, N.y * 8.5 + fbm(N * 3.0) * 1.2, N.z * 2.2));
      vec3 pA = vec3(0.10, 0.16, 0.28);
      vec3 pB = vec3(0.22, 0.24, 0.38);
      vec3 pC = vec3(0.36, 0.27, 0.42);
      vec3 pcol = mix(pA, pB, smoothstep(0.35, 0.65, bands));
      pcol = mix(pcol, pC, smoothstep(0.58, 0.82, fbm(N * 4.0 + 5.0)) * 0.6);
      float rim = pow(1.0 - max(dot(N, -d), 0.0), 3.0);
      float terminator = smoothstep(-0.05, 0.25, ndl);
      base = pcol * (0.008 + lit * 0.26) * (0.72 + 0.42 * bands);
      base += vec3(0.14, 0.38, 0.68) * rim * (0.12 + 0.88 * terminator) * 0.5;
      base += vec3(0.015, 0.035, 0.075) * 0.12; // 暗面保留一点环境色
    }
  }
  // 大气外晕
  float haloSize = asin(clamp(R / D, 0.0, 1.0));
  float ang = acos(clamp(dot(d, planetDir), -1.0, 1.0));
  float halo = exp(-pow((ang - haloSize * 1.02) / 0.032, 2.0));
  base += vec3(0.12, 0.35, 0.65) * halo * 0.12;
  return base;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 d = normalize(uCamFwd + uCamRight * (ndc.x * uTanHalfFov * uAspect) + uCamUp * (ndc.y * uTanHalfFov));

  // 底色
  vec3 col = mix(vec3(0.008, 0.014, 0.032), vec3(0.012, 0.024, 0.05), vUv.y) * 0.8;
  col += vec3(0.016, 0.028, 0.055) * (0.5 + 0.5 * d.y);

  // 星云
  col += nebulaColor(d, uSunDir) * 0.42 * uNebulaGain;

  // 行星
  col += planetShade(d, normalize(uPlanetDir), normalize(uSunDir));

  // 星点
  col += starField(d, uTime) * uBgGain;

  // 主光天体
  vec3 sd = normalize(uSunDir);
  float sdot = dot(d, sd);
  float sunDisc = smoothstep(0.99955, 0.99982, sdot);
  float corona = pow(max(sdot, 0.0), 900.0) * 3.2 + pow(max(sdot, 0.0), 90.0) * 0.55 + pow(max(sdot, 0.0), 12.0) * 0.10;
  vec3 sunCol = uSunColor * (sunDisc * 26.0 + corona * 2.6);
  col += sunCol;

  // 轻微冷色暗角（背景层）
  col *= 1.0 - 0.16 * smoothstep(0.55, 1.25, length(ndc));
  outColor = vec4(col, 1.0);
}`;

// ---------------- 泛光 / 后处理 ----------------
export const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  outColor = vec4(c * contrib, 1.0);
}`;

export const DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  outColor = vec4(c * 0.25, 1.0);
}`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  c += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  outColor = vec4(c, 1.0);
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uB0;
uniform sampler2D uB1;
uniform sampler2D uB2;
uniform sampler2D uB3;
uniform sampler2D uB4;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uTime;
uniform float uVignette;
uniform float uGrain;
uniform float uSaturation;
uniform vec2 uRes;
out vec4 outColor;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec2 uv = vUv;
  vec3 scene = texture(uScene, uv).rgb;
  vec3 bloom = texture(uB0, uv).rgb * 0.34 + texture(uB1, uv).rgb * 0.28 + texture(uB2, uv).rgb * 0.20 + texture(uB3, uv).rgb * 0.12 + texture(uB4, uv).rgb * 0.08;
  vec3 col = scene + bloom * uBloomStrength;
  col *= uExposure;
  col = aces(col);
  // 轻微调色：暗部偏冷，高光偏暖
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSaturation);
  col += vec3(-0.012, 0.0, 0.022) * (1.0 - smoothstep(0.0, 0.45, lum));
  col += vec3(0.02, 0.008, -0.015) * smoothstep(0.55, 1.0, lum);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  // 暗角
  vec2 q = vUv - 0.5;
  float vig = smoothstep(0.78, 0.25, length(q * vec2(1.05, 1.18)));
  col *= mix(1.0, vig, uVignette);
  // 轻微胶片颗粒 + 抖动，抑制暗部色带
  float n = hash12(gl_FragCoord.xy + fract(uTime) * 113.0) - 0.5;
  col += n * uGrain;
  outColor = vec4(col, 1.0);
}`;

// 纹理四边形（舰桥窗外视图等）
export const TEXQUAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}`;
export const TEXQUAD_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uBoost;
uniform float uTime;
uniform float uAspectFit;
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  // 玻璃内侧轻微冷色与扫描感
  c *= vec3(0.94, 0.99, 1.06) * uBoost;
  float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
  c *= 0.85 + 0.15 * edge;
  outColor = vec4(c, 1.0);
}`;

// ---------------- 推进尾焰（实例化锥体） ----------------
export const PLUME_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; // x=t(0..1), y/z=单位圆 * 轮廓半径
layout(location=1) in vec3 iOrigin;
layout(location=2) in vec3 iDir;
layout(location=3) in vec3 iColor;
layout(location=4) in vec4 iParams; // radius, length, intensity, seed
uniform mat4 uViewProj;
out float vT;
out float vAngle;
out vec3 vColor;
out float vIntensity;
out float vSeed;
void main() {
  vec3 dir = normalize(iDir);
  vec3 ref = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 side = normalize(cross(dir, ref));
  vec3 up2 = cross(side, dir);
  float t = aPos.x;
  float radius = iParams.x;
  vec3 wp = iOrigin + dir * (t * iParams.y) + side * (aPos.z * radius) + up2 * (aPos.y * radius);
  vT = t;
  vAngle = atan(aPos.y, aPos.z);
  vColor = iColor;
  vIntensity = iParams.z;
  vSeed = iParams.w;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
export const PLUME_FS = `#version 300 es
precision highp float;
in float vT;
in float vAngle;
in vec3 vColor;
in float vIntensity;
in float vSeed;
uniform float uTime;
uniform float uLayer;
out vec4 outColor;
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
void main() {
  float t = vT;
  float fadeIn = smoothstep(0.0, 0.045, t);
  float fadeOut = pow(max(1.0 - t, 0.0), uLayer > 1.5 ? 1.15 : 1.7);
  float flick = 0.82 + 0.18 * sin(uTime * 41.0 + vSeed * 37.0 + t * 14.0);
  float flow = 0.72 + 0.28 * sin(vAngle * 7.0 + t * 24.0 * (0.7 + 0.3 * h1(vSeed)) - uTime * 26.0 + vSeed * 20.0);
  float radial = 0.7 + 0.3 * sin(vAngle * 3.0 + vSeed * 10.0 + uTime * 6.0);
  vec3 hot = vec3(1.0, 0.93, 0.82);
  vec3 warm = vec3(1.0, 0.56, 0.22);
  vec3 col = mix(hot, vColor, smoothstep(0.02, 0.42, t));
  col = mix(col, vColor * vec3(0.85, 0.45, 0.35), smoothstep(0.5, 1.0, t) * 0.4);
  float a = fadeIn * fadeOut * flick * flow * radial * vIntensity;
  if (uLayer > 1.5) a *= 0.42;
  if (uLayer < 0.5) a *= 1.25;
  outColor = vec4(col * a, 1.0);
}`;

// ---------------- 主光束（圆柱壳） ----------------
export const BEAM_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; // x∈[0,1], y/z 单位圆
layout(location=1) in vec2 aUv;
uniform vec3 uStart;
uniform vec3 uEnd;
uniform float uRadius;
uniform mat4 uViewProj;
out vec3 vWorld;
out float vT;
out float vAngle;
out float vAlong;
void main() {
  vec3 axis = uEnd - uStart;
  float len = length(axis);
  vec3 dir = axis / max(len, 0.0001);
  vec3 ref = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 side = normalize(cross(dir, ref));
  vec3 up2 = cross(side, dir);
  float t = aPos.x;
  vec3 wp = uStart + dir * (t * len) + side * (aPos.y * uRadius) + up2 * (aPos.z * uRadius);
  vWorld = wp;
  vT = t;
  vAngle = atan(aPos.y, aPos.z);
  vAlong = t * len;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
export const BEAM_FS = `#version 300 es
precision highp float;
in vec3 vWorld;
in float vT;
in float vAngle;
in float vAlong;
uniform vec3 uColor;
uniform vec3 uColorHot;
uniform float uIntensity;
uniform float uTime;
uniform float uPulse;
out vec4 outColor;
void main() {
  float flow1 = 0.62 + 0.38 * sin(vAlong * 0.11 - uTime * 26.0 + vAngle * 2.0);
  float flow2 = 0.75 + 0.25 * sin(vAlong * 0.045 - uTime * 11.0 - vAngle * 4.0 + 1.7);
  float flow3 = 0.8 + 0.2 * sin(vAngle * 9.0 + uTime * 14.0 + vAlong * 0.03);
  float bands = 0.7 + 0.3 * sin(vAlong * 0.5 - uTime * 40.0);
  float coreMix = clamp(uPulse, 0.0, 1.0);
  vec3 col = mix(uColor, uColorHot, coreMix * 0.55 + 0.25 * flow1 * coreMix);
  float a = uIntensity * flow1 * flow2 * flow3 * bands;
  outColor = vec4(col * a, 1.0);
}`;

// ---------------- 光条 / 弹道 / 全息线（实例化朝向相机的带状四边形） ----------------
export const STREAK_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner; // x: 0..1 along, y: -1..1 across
layout(location=1) in vec3 iStart;
layout(location=2) in vec3 iEnd;
layout(location=3) in vec3 iColor;
layout(location=4) in vec4 iParams; // width, intensity, mode, seed
uniform mat4 uView;
uniform mat4 uProj;
out float vU;
out float vV;
out vec3 vColor;
out float vIntensity;
out float vMode;
out float vSeed;
void main() {
  vec4 vs0 = uView * vec4(iStart, 1.0);
  vec4 vs1 = uView * vec4(iEnd, 1.0);
  vec3 p = mix(vs0.xyz, vs1.xyz, aCorner.x);
  vec3 dv = vs1.xyz - vs0.xyz;
  vec2 dir2 = dv.xy;
  float dl = length(dir2);
  dir2 = dl > 1e-5 ? dir2 / dl : vec2(1.0, 0.0);
  vec2 side2 = vec2(-dir2.y, dir2.x);
  float width = iParams.x;
  p.xy += side2 * (aCorner.y * width * 0.5);
  vU = aCorner.x;
  vV = aCorner.y;
  vColor = iColor;
  vIntensity = iParams.y;
  vMode = iParams.z;
  vSeed = iParams.w;
  gl_Position = uProj * vec4(p, 1.0);
}`;
export const STREAK_FS = `#version 300 es
precision highp float;
in float vU;
in float vV;
in vec3 vColor;
in float vIntensity;
in float vMode;
in float vSeed;
uniform float uTime;
out vec4 outColor;
void main() {
  float across = exp(-vV * vV * 3.2);
  float along = 1.0;
  if (vMode > 0.5 && vMode < 1.5) {
    // 脉冲弹 / 带亮头的短尾
    along = smoothstep(0.0, 0.35, vU) * (0.35 + 0.65 * vU) + smoothstep(0.86, 1.0, vU) * 1.6;
  } else if (vMode > 1.5 && vMode < 2.5) {
    // 曳光弹：亮点集中在头部
    along = smoothstep(0.0, 0.55, vU) * 0.55 + smoothstep(0.8, 1.0, vU) * 1.3;
    across = exp(-vV * vV * 4.5);
  } else if (vMode > 2.5) {
    // 全息扫描线
    float scan = 0.65 + 0.35 * sin(vU * 90.0 + uTime * 7.0 + vSeed * 10.0);
    along = scan;
  }
  float flick = 0.9 + 0.1 * sin(uTime * 23.0 + vSeed * 31.0);
  float a = across * along * vIntensity * flick;
  outColor = vec4(vColor * a, 1.0);
}`;

// ---------------- 发光粒子 / 耀斑（实例化面向相机四边形） ----------------
export const SPRITE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 iPos;
layout(location=2) in vec3 iColor;
layout(location=3) in vec4 iParams; // size, intensity, shape, seed
uniform mat4 uView;
uniform mat4 uProj;
out vec2 vP;
out vec3 vColor;
out float vIntensity;
out float vShape;
out float vSeed;
void main() {
  vec4 vs = uView * vec4(iPos, 1.0);
  vs.xy += aCorner * iParams.x;
  vP = aCorner;
  vColor = iColor;
  vIntensity = iParams.y;
  vShape = iParams.z;
  vSeed = iParams.w;
  gl_Position = uProj * vs;
}`;
export const SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vP;
in vec3 vColor;
in float vIntensity;
in float vShape;
in float vSeed;
uniform float uTime;
out vec4 outColor;
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
void main() {
  vec2 p = vP;
  float r = length(p);
  float a = 0.0;
  vec3 col = vColor;
  if (vShape < 0.5) {
    // 柔光
    a = exp(-r * r * 4.5) + 0.22 * exp(-r * r * 1.3);
    a *= 1.0 - smoothstep(0.82, 1.0, r);
  } else if (vShape < 1.5) {
    // 星芒 / 爆发闪光
    float ang = vSeed * 6.2831;
    float c = cos(ang), s = sin(ang);
    vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    float core = exp(-r * r * 16.0);
    float glow = exp(-r * r * 2.6) * 0.38;
    float ray1 = exp(-abs(q.y) * 34.0) * exp(-abs(q.x) * 3.2);
    float ray2 = exp(-abs(q.x) * 34.0) * exp(-abs(q.y) * 4.2);
    float ray3 = exp(-abs(q.x - q.y) * 30.0) * exp(-abs(q.x + q.y) * 5.5) * 0.4;
    a = (core * 1.6 + glow + (ray1 + ray2 + ray3) * 0.85) * (1.0 - smoothstep(0.86, 1.0, r));
  } else if (vShape < 2.5) {
    // 冲击环
    float ring = exp(-pow((r - 0.72) / 0.075, 2.0));
    float inner = exp(-r * r * 3.0) * 0.12;
    a = (ring + inner) * (1.0 - smoothstep(0.95, 1.0, r));
  } else {
    // 烟尘 / 雾
    float n = 0.6 + 0.4 * sin(p.x * 7.0 + vSeed * 19.0 + sin(p.y * 6.0 + vSeed * 7.0) * 2.0) * sin(p.y * 5.0 + vSeed * 11.0);
    a = exp(-r * r * 2.8) * n * (1.0 - smoothstep(0.75, 1.0, r));
  }
  float flick = 0.93 + 0.07 * sin(uTime * 19.0 + vSeed * 43.0);
  outColor = vec4(col * a * vIntensity * flick, 1.0);
}`;

// ---------------- 能量护盾（单位球 + 每舰 uniform） ----------------
export const SHIELD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vLocal;
out vec3 vWorld;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorld = wp.xyz;
  vLocal = aPos;
  gl_Position = uViewProj * wp;
}`;
export const SHIELD_FS = `#version 300 es
precision highp float;
in vec3 vLocal;
in vec3 vWorld;
uniform mat4 uModel;
uniform vec3 uCamPos;
uniform vec3 uRadii;
uniform float uTime;
uniform float uOpacity;
uniform float uActivate;
uniform float uPhase;
uniform float uWave;
uniform vec3 uColorA;
uniform vec3 uColorB;
out vec4 outColor;
void main() {
  mat3 M = mat3(uModel);
  vec3 nW = normalize(M * (vLocal / uRadii));
  vec3 V = normalize(uCamPos - vWorld);
  float fres = pow(1.0 - abs(dot(nW, V)), 2.4);
  float lon = atan(vLocal.z, vLocal.x);
  float lat = asin(clamp(vLocal.y, -1.0, 1.0));
  float t = uTime;
  // 六边形能量格网（按物理尺度缩放，避免极点奇异）
  vec3 q = vLocal * uRadii / 22.0;
  float h1 = sin(q.x * 0.92 + q.z * 0.53 + 0.6);
  float h2 = sin(q.x * 0.92 - q.z * 0.53 + 2.1);
  float h3 = sin(q.z * 1.06 + 1.2);
  float grid = max(max(abs(h1), abs(h2)), abs(h3));
  float lattice = smoothstep(0.965, 0.998, grid);
  float cellGlow = smoothstep(0.72, 0.99, grid) * 0.22;
  // 沿舰体的能量扫描带
  float scanA = exp(-pow(fract((vLocal.x * 0.5 + 0.5) - t * 0.18 + uPhase * 0.07) - 0.5, 2.0) * 900.0);
  float scanB = 0.5 + 0.5 * sin(vLocal.x * 26.0 - vLocal.y * 9.0 + t * 2.2 + uPhase);
  // 展开波：从舰首扫到舰尾
  float wf = mix(-1.15, 1.18, clamp(uActivate, 0.0, 1.3));
  float wave = exp(-pow((vLocal.x - wf) / 0.11, 2.0));
  float body = uOpacity * (0.030 * fres + 0.16 * fres * fres + 0.58 * lattice * (0.45 + 0.55 * fres) + 0.12 * cellGlow + 0.02 + 0.05 * scanA + 0.015 * scanB);
  float edge = smoothstep(0.62, 1.0, fres);
  float a = body + wave * uOpacity * (0.55 + 0.85 * fres + 0.7 * lattice) * uWave;
  a += edge * edge * uOpacity * 0.10;
  vec3 col = mix(uColorA, uColorB, clamp(fres * 0.9 + wave * 0.8 + lattice * 0.45, 0.0, 1.0));
  col = mix(col, vec3(0.95, 1.0, 1.0), wave * 0.7 + edge * 0.25);
  outColor = vec4(col * a, 1.0);
}`;

// ---------------- 体素碎片（实例化立方体） ----------------
export const DEBRIS_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 iPos;
layout(location=3) in vec3 iSize;
layout(location=4) in vec3 iAxis;
layout(location=5) in vec4 iP1; // angle, glow, seed, pad
layout(location=6) in vec3 iColor;
uniform mat4 uViewProj;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
out float vGlow;
vec3 rotAxis(vec3 v, vec3 axis, float ang) {
  float c = cos(ang), s = sin(ang);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}
void main() {
  vec3 p = rotAxis(aPos * iSize, normalize(iAxis + vec3(1e-5)), iP1.x);
  vec3 wp = iPos + p;
  vec3 n = rotAxis(aNormal / max(iSize, vec3(1e-4)), normalize(iAxis + vec3(1e-5)), iP1.x);
  vWorld = wp;
  vNormal = normalize(n);
  vColor = iColor;
  vGlow = iP1.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;
export const DEBRIS_FS = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;
in float vGlow;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
out vec4 outColor;
void main() {
  vec3 N = normalize(vNormal);
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 albedo = pow(vColor, vec3(2.2));
  vec3 amb = mix(uGroundColor, uSkyColor, 0.5 + 0.5 * N.y);
  vec3 col = albedo * (uSunColor * (0.25 + 0.75 * ndl) + amb) + albedo * vGlow * 4.5;
  outColor = vec4(col, 1.0);
}`;