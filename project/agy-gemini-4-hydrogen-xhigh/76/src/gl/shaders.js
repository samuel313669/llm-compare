/**
 * GLSL ES 3.00 shaders for B200 silicon sculpture:
 * - Procedural anisotropic silicon & thin-film interference + cutaway hatching
 * - Instanced compute shards, data packets, tensor loom beams, datacenter racks
 * - Selective bloom, 32x18 block min/max stats, and self-referential quantization/microscaling composite
 */

export const MAIN_VS = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in float aMatId;

uniform mat4 uProjView;
uniform mat4 uModel;
uniform mat3 uNormalMat;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vMatId;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(uNormalMat * aNormal);
  vUv = aUv;
  vMatId = aMatId;
  gl_Position = uProjView * wp;
}
`;

export const INST_VS = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

// Per-instance attributes
layout(location = 3) in vec4 aInstPosYaw;   // xyz = world pos, w = yaw radians
layout(location = 4) in vec3 aInstScale;    // xyz = scale
layout(location = 5) in vec4 aInstColorGlow;// rgb = tint, a = glow intensity
layout(location = 6) in float aInstMatId;   // material id

uniform mat4 uProjView;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vMatId;
out vec4 vInstColorGlow;

void main() {
  float c = cos(aInstPosYaw.w);
  float s = sin(aInstPosYaw.w);
  vec3 scaled = aPos * aInstScale;
  vec3 rotPos = vec3(
    c * scaled.x + s * scaled.z,
    scaled.y,
   -s * scaled.x + c * scaled.z
  );
  vec3 wp = rotPos + aInstPosYaw.xyz;
  vec3 rotNorm = normalize(vec3(
    c * aNormal.x + s * aNormal.z,
    aNormal.y,
   -s * aNormal.x + c * aNormal.z
  ));

  vWorldPos = wp;
  vNormal = rotNorm;
  vUv = aUv;
  vMatId = aInstMatId;
  vInstColorGlow = aInstColorGlow;
  gl_Position = uProjView * vec4(wp, 1.0);
}
`;

const SHARED_FS_FUNCTIONS = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Thin-film iridescent silicon sheen at grazing angles
vec3 thinFilmSilicon(float ndotv, vec2 uv) {
  float phase = (1.0 - ndotv) * 6.5 + (uv.x + uv.y) * 1.4;
  vec3 film = 0.5 + 0.5 * cos(phase + vec3(1.8, 0.35, 3.6));
  vec3 basePalette = mix(vec3(0.035, 0.048, 0.062), vec3(0.24, 0.56, 0.32), film.g * 0.72);
  return mix(basePalette, vec3(0.68, 0.48, 0.24), film.r * 0.28);
}

// Hierarchical die lithography pattern (GPC -> TPC -> SM grid)
vec3 dieLithography(vec2 uv, float cityWeight, float waveVal, float seamGlow, float time, vec3 worldPos) {
  vec2 gpc = fract(uv * vec2(4.0, 6.0));
  vec2 sm = fract(uv * vec2(16.0, 24.0));
  vec2 cell = floor(uv * vec2(16.0, 24.0));

  float gpcBorder = smoothstep(0.06, 0.0, min(min(gpc.x, 1.0 - gpc.x), min(gpc.y, 1.0 - gpc.y)));
  float smBorder = smoothstep(0.11, 0.02, min(min(sm.x, 1.0 - sm.x), min(sm.y, 1.0 - sm.y)));
  float busLine = smoothstep(0.05, 0.0, abs(gpc.x - 0.5)) + smoothstep(0.05, 0.0, abs(gpc.y - 0.5));

  float cellSeed = hash21(cell);
  float pulse = 0.50 + 0.50 * sin(time * 2.4 + cellSeed * 18.0);

  // Nocturnal city illumination on die surface
  float litWindow = step(0.36, cellSeed) * (0.35 + 0.65 * pulse);
  vec3 avenueCol = mix(vec3(0.84, 0.58, 0.30), vec3(0.54, 0.92, 0.34), step(0.62, hash21(cell + 7.1)));
  vec3 cityGlow = (gpcBorder * 0.65 + busLine * 0.38) * vec3(0.82, 0.58, 0.30)
                + (1.0 - smBorder) * litWindow * avenueCol * 0.58;

  // Starvation vs Saturation contrast
  float saturationMask = smoothstep(-0.08, 0.08, waveVal - abs(worldPos.x) * 0.55 - (1.0 - uv.y) * 0.25);
  float activeFactor = mix(1.0, saturationMask, step(0.01, 1.99 - waveVal));

  float idleSpark = step(0.93, hash21(cell + floor(time * 1.5) * 0.01)) * 0.14;
  vec3 starvedCol = vec3(0.02, 0.03, 0.04) + idleSpark * vec3(0.80, 0.52, 0.24);
  vec3 litFinal = mix(starvedCol, cityGlow, activeFactor);

  // NV-HBI seam edge illumination near x == 0
  float nearSeam = exp(-abs(worldPos.x) * 20.0);
  float seamPulse = 0.6 + 0.4 * sin(worldPos.z * 14.0 - time * 5.2);
  vec3 seamCol = vec3(0.58, 0.94, 0.36) * nearSeam * seamGlow * (0.55 + seamPulse * 0.65);

  vec3 dormantEtch = vec3(0.02, 0.028, 0.035) + gpcBorder * vec3(0.06, 0.08, 0.05) + smBorder * vec3(0.025, 0.032, 0.038);
  return mix(dormantEtch, litFinal, cityWeight) + seamCol;
}
`;

export const MAIN_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vMatId;

uniform vec3 uCamPos;
uniform vec3 uPointerWorld;
uniform float uPointerStrength;
uniform float uTime;
uniform float uCity;
uniform float uSeamGlow;
uniform float uDataFlow;
uniform float uWaveProgress;
uniform float uThermal;
uniform float uCutEnabled;
uniform float uCutX;
uniform float uFade;
uniform vec4 uInstOverride; // optional tint override for uniform meshes

out vec4 fragColor;

${SHARED_FS_FUNCTIONS}

void main() {
  if (uCutEnabled > 0.5 && vWorldPos.x > uCutX) {
    discard;
  }

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);

  // Cutaway interior cross-section face & bright slice rim
  float cutDist = abs(vWorldPos.x - uCutX);
  float onCutRim = uCutEnabled > 0.5 ? smoothstep(0.032, 0.0, cutDist) : 0.0;

  if (uCutEnabled > 0.5 && !gl_FrontFacing) {
    float hatch = step(0.5, fract((vWorldPos.y + vWorldPos.z) * 16.0));
    vec3 secCol = mix(vec3(0.14, 0.18, 0.22), vec3(0.84, 0.62, 0.34), hatch * 0.55);
    secCol += vec3(0.62, 0.95, 0.36) * onCutRim * 1.4;
    fragColor = vec4(secCol * uFade, 1.0);
    return;
  }

  vec3 L1 = normalize(vec3(0.65, 1.15, 0.55));
  vec3 L2 = normalize(vec3(-0.8, 0.45, -0.7));
  float ndotl1 = max(dot(N, L1), 0.0);
  float ndotl2 = max(dot(N, L2), 0.0);
  float ndotv = max(dot(N, V), 0.0);
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 48.0);

  // Cursor spotlight perturbation
  vec3 toPtr = uPointerWorld - vWorldPos;
  float ptrDist = length(toPtr);
  float ptrSpot = exp(-ptrDist * ptrDist * 0.85) * uPointerStrength;
  vec3 Lptr = ptrDist > 0.001 ? toPtr / ptrDist : N;
  float ptrDiff = max(dot(N, Lptr), 0.0) * ptrSpot;
  float ptrSpec = pow(max(dot(N, normalize(Lptr + V)), 0.0), 28.0) * ptrSpot;

  vec3 baseCol = vec3(0.1);
  vec3 emissive = vec3(0.0);
  float metallic = 0.25;

  int mat = int(vMatId + 0.5);

  if (mat == 0) {
    // Organic Substrate
    float grid = smoothstep(0.06, 0.0, min(fract(vUv.x * 24.0), fract(vUv.y * 20.0)));
    baseCol = vec3(0.045, 0.065, 0.058) + grid * vec3(0.03, 0.05, 0.04);
    metallic = 0.15;
  } else if (mat == 1) {
    // CoWoS-L Silicon Interposer with copper trace avenues
    float traceX = smoothstep(0.12, 0.0, abs(fract(vUv.x * 36.0) - 0.5));
    float traceZ = smoothstep(0.12, 0.0, abs(fract(vUv.y * 28.0) - 0.5));
    float traces = max(traceX, traceZ);
    baseCol = mix(vec3(0.09, 0.11, 0.13), vec3(0.75, 0.56, 0.30), traces * 0.65);
    float pulse = pow(0.5 + 0.5 * sin(abs(vWorldPos.x) * 18.0 - uTime * 5.0), 4.0);
    emissive += traces * vec3(0.62, 0.94, 0.36) * (0.12 + uDataFlow * 1.15 * pulse);
    metallic = 0.65;
  } else if (mat == 2) {
    // Blackwell Dual Die: Thin-Film Interference + Nocturnal City + Seam Glow
    vec3 film = thinFilmSilicon(ndotv, vUv);
    baseCol = mix(vec3(0.06, 0.08, 0.10), film, 0.62);
    float waveVal = uDataFlow > 0.05 ? uWaveProgress * 2.0 : 2.0;
    emissive += dieLithography(vUv, uCity, waveVal, uSeamGlow, uTime, vWorldPos);
    metallic = 0.85;
  } else if (mat == 3) {
    // HBM3e 6-tier Memory Stacks
    float tier = smoothstep(0.15, 0.0, abs(fract(vUv.y * 6.0) - 0.5));
    baseCol = mix(vec3(0.12, 0.15, 0.18), vec3(0.32, 0.38, 0.42), tier);
    float hbmWave = 0.5 + 0.5 * sin(vUv.y * 12.0 - uTime * 4.5);
    emissive += tier * vec3(0.35, 0.88, 0.72) * (0.15 + uDataFlow * 1.1 * hbmWave);
    metallic = 0.78;
  } else if (mat == 4) {
    // Brushed Titanium / Retention Frame / Rack Chassis
    float brush = hash21(vec2(floor(vUv.x * 160.0), floor(vUv.y * 16.0))) * 0.06;
    baseCol = vec3(0.15, 0.18, 0.21) + brush;
    metallic = 0.82;
  } else if (mat == 5) {
    // Copper Power Busbar / NVLink Spine Cable
    baseCol = vec3(0.84, 0.60, 0.34);
    float flow = pow(0.5 + 0.5 * sin(vUv.x * 24.0 - uTime * 6.0), 5.0);
    emissive += vec3(0.95, 0.74, 0.38) * flow * (0.35 + uThermal * 0.9);
    metallic = 0.92;
  } else if (mat == 6) {
    // Direct-to-chip Liquid Cooling Manifold (Cyan Cool -> Coral Warm)
    float heatGrad = clamp(vUv.x, 0.0, 1.0);
    vec3 coolC = vec3(0.32, 0.78, 0.92);
    vec3 warmC = vec3(0.94, 0.48, 0.32);
    vec3 fluid = mix(coolC, warmC, heatGrad);
    float ripple = 0.55 + 0.45 * sin(vUv.x * 20.0 - uTime * 4.8);
    baseCol = fluid * 0.42;
    emissive += fluid * ripple * (0.32 + uThermal * 1.1);
    metallic = 0.5;
  } else if (mat == 7) {
    // Grace CPU Satin Silver Heatspreader
    float fineGrid = smoothstep(0.08, 0.0, min(fract(vUv.x * 10.0), fract(vUv.y * 10.0)));
    baseCol = vec3(0.48, 0.54, 0.60) - fineGrid * 0.1;
    emissive += fineGrid * vec3(0.35, 0.72, 0.86) * 0.15;
    metallic = 0.88;
  } else if (mat == 8) {
    // NV-HBI High-Brightness Waveguide Bridge
    float wave = 0.55 + 0.45 * sin(vUv.x * 28.0 - uTime * 6.2);
    baseCol = vec3(0.25, 0.35, 0.25);
    emissive = mix(vec3(0.85, 0.65, 0.32), vec3(0.62, 0.96, 0.38), wave) * (0.7 + uSeamGlow * 1.2);
    metallic = 0.9;
  }

  vec3 fres = mix(vec3(0.04), baseCol, metallic);
  float rim = pow(1.0 - ndotv, 3.2);

  vec3 lit = baseCol * (0.16 + ndotl1 * 0.82 + ndotl2 * 0.32)
           + fres * spec1 * 1.35
           + vec3(0.55, 0.88, 0.45) * rim * 0.22
           + baseCol * ptrDiff * 0.95
           + vec3(0.75, 0.96, 0.58) * ptrSpec * 1.15
           + emissive;

  if (onCutRim > 0.01) {
    lit = mix(lit, vec3(0.75, 1.0, 0.48) * 1.6, onCutRim);
  }

  lit *= (0.4 + 0.6 * uInstOverride.a) * uInstOverride.rgb;
  fragColor = vec4(lit * uFade, 1.0);
}
`;

export const INST_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vMatId;
in vec4 vInstColorGlow;

uniform vec3 uCamPos;
uniform vec3 uPointerWorld;
uniform float uPointerStrength;
uniform float uTime;
uniform float uCutEnabled;
uniform float uCutX;
uniform float uFade;

out vec4 fragColor;

void main() {
  if (uCutEnabled > 0.5 && vWorldPos.x > uCutX) {
    discard;
  }
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L1 = normalize(vec3(0.6, 1.1, 0.5));
  float ndotl = max(dot(N, L1), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);

  float ptrDist = length(uPointerWorld - vWorldPos);
  float ptrBoost = exp(-ptrDist * ptrDist * 0.7) * uPointerStrength;

  vec3 base = vInstColorGlow.rgb;
  float glow = vInstColorGlow.a;

  // Rack tower architectural bands if matId == 10
  float band = 1.0;
  if (vMatId > 9.5) {
    band = 0.35 + 0.65 * smoothstep(0.18, 0.02, abs(fract(vUv.y * 18.0) - 0.5));
  }

  vec3 col = base * (0.28 + 0.72 * ndotl) * band
           + base * glow * (1.0 + ptrBoost * 0.9)
           + vec3(0.62, 0.95, 0.42) * rim * 0.25 * glow;

  float cutRim = uCutEnabled > 0.5 ? smoothstep(0.03, 0.0, abs(vWorldPos.x - uCutX)) : 0.0;
  col = mix(col, vec3(0.75, 1.0, 0.48) * 1.5, cutRim);

  fragColor = vec4(col * uFade, 1.0);
}
`;

export const FULLSCREEN_VS = /* glsl */ `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  // Fullscreen triangle without vertex buffer
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const BLOOM_FS = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelDir;
uniform float uThreshold;

out vec4 fragColor;

void main() {
  float weights[3] = float[](0.3829, 0.2417, 0.0606);
  vec3 acc = vec3(0.0);
  for (int i = -2; i <= 2; i++) {
    float w = weights[abs(i)];
    vec3 s = texture(uTex, vUv + uTexelDir * float(i)).rgb;
    if (uThreshold > 0.0) {
      float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
      float keep = smoothstep(uThreshold, uThreshold + 0.35, l);
      s *= keep;
    }
    acc += s * w;
  }
  fragColor = vec4(acc, 1.0);
}
`;

export const STATS_FS = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uSceneTex;

out vec4 fragColor;

// Computes real per-block [minLuma, maxLuma, avgLuma] for the 32x18 micro-scaling blocks
void main() {
  vec2 blockSize = vec2(1.0 / 32.0, 1.0 / 18.0);
  vec2 blockOrigin = floor(vUv * vec2(32.0, 18.0)) * blockSize;

  float minL = 1.0;
  float maxL = 0.0;
  float sumL = 0.0;

  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 suv = blockOrigin + (vec2(float(x) + 0.5, float(y) + 0.5) / 4.0) * blockSize;
      vec3 c = texture(uSceneTex, suv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      minL = min(minL, l);
      maxL = max(maxL, l);
      sumL += l;
    }
  }
  fragColor = vec4(minL, maxL, sumL / 16.0, 1.0);
}
`;

export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform sampler2D uStatsTex;
uniform vec2 uResolution;
uniform float uQuantize;
uniform float uMicroReveal;
uniform float uLensActive;
uniform vec2 uPointerUv;
uniform float uTime;

out vec4 fragColor;

float bayer4x4(vec2 pix) {
  int x = int(mod(pix.x, 4.0));
  int y = int(mod(pix.y, 4.0));
  int idx = y * 4 + x;
  float m[16] = float[](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

vec3 lithoPalette(float t) {
  // 4-ink unified aesthetic palette: obsidian -> slate -> copper -> photonic emerald
  vec3 c0 = vec3(0.024, 0.030, 0.038);
  vec3 c1 = vec3(0.145, 0.205, 0.245);
  vec3 c2 = vec3(0.840, 0.595, 0.330);
  vec3 c3 = vec3(0.600, 0.920, 0.360);
  if (t < 0.33) return mix(c0, c1, smoothstep(0.0, 0.33, t));
  if (t < 0.68) return mix(c1, c2, smoothstep(0.33, 0.68, t));
  return mix(c2, c3, smoothstep(0.68, 1.0, t));
}

void main() {
  vec2 offset = (vUv - 0.5) * 0.0014;
  float r = texture(uSceneTex, vUv + offset).r;
  float g = texture(uSceneTex, vUv).g;
  float b = texture(uSceneTex, vUv - offset).b;
  vec3 hdr = vec3(r, g, b) + texture(uBloomTex, vUv).rgb * 0.36;

  // ACES-like filmic curve
  vec3 tone = (hdr * (2.51 * hdr + 0.03)) / (hdr * (2.43 * hdr + 0.59) + 0.14);
  tone = clamp(tone, 0.0, 1.0);

  vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  float ptrDist = length((vUv - uPointerUv) * aspect);
  float insideLoupe = uLensActive > 0.5 ? (1.0 - smoothstep(0.15, 0.175, ptrDist)) : 0.0;
  float loupeRim = uLensActive > 0.5 ? smoothstep(0.006, 0.0, abs(ptrDist - 0.165)) : 0.0;

  float effQuant = max(uQuantize, uLensActive * 0.85 * (1.0 - insideLoupe));
  float effMicro = max(uMicroReveal, uLensActive * insideLoupe);

  if (effQuant > 0.01 || effMicro > 0.01) {
    float blockPx = mix(1.0, 4.0, effQuant * (1.0 - effMicro * 0.85));
    vec2 pixCoord = floor((vUv * uResolution) / blockPx) * blockPx;
    vec2 qUv = (pixCoord + blockPx * 0.5) / uResolution;
    vec3 qSample = texture(uSceneTex, qUv).rgb + texture(uBloomTex, qUv).rgb * 0.25;
    float globalLuma = clamp(pow(dot(qSample, vec3(0.2126, 0.7152, 0.0722)), 0.85), 0.0, 1.0);

    vec4 stats = texelFetch(uStatsTex, clamp(ivec2(vUv * vec2(32.0, 18.0)), ivec2(0), ivec2(31, 17)), 0);
    float bMin = stats.r;
    float bMax = stats.g;
    float localNorm = clamp((globalLuma - bMin) / max(0.06, bMax - bMin), 0.0, 1.0);

    float dither = (bayer4x4(pixCoord / blockPx) - 0.5) * 0.26;
    float globalSteps = floor(clamp(globalLuma * 0.96 + dither, 0.0, 0.999) * 4.0) / 3.0;
    float microSteps  = floor(clamp(localNorm * 0.94 + dither * 0.30, 0.0, 0.999) * 4.0) / 3.0;

    vec3 printGlobal = lithoPalette(globalSteps);
    vec3 printMicro  = mix(lithoPalette(microSteps), qSample * 1.1, 0.28);

    vec2 blkFrac = fract(vUv * vec2(32.0, 18.0));
    float blkBorder = smoothstep(0.035, 0.0, min(min(blkFrac.x, 1.0 - blkFrac.x), min(blkFrac.y, 1.0 - blkFrac.y)));
    printMicro += vec3(0.62, 0.94, 0.36) * blkBorder * 0.25;

    vec3 quantColor = mix(printGlobal, printMicro, effMicro);
    tone = mix(tone, quantColor, clamp(effQuant + effMicro * 0.85, 0.0, 1.0));
  }

  // Loupe ring highlight
  tone = mix(tone, vec3(0.62, 0.95, 0.38), loupeRim * 0.9);

  // Vignette & ultra-fine deterministic grain
  float vig = smoothstep(1.18, 0.32, length((vUv - 0.5) * vec2(1.25, 1.0)));
  tone *= mix(0.76, 1.0, vig);

  float grain = fract(sin(dot(gl_FragCoord.xy + uTime * 11.0, vec2(12.9898, 78.233))) * 43758.5453);
  tone += (grain - 0.5) * 0.014;

  fragColor = vec4(clamp(tone, 0.0, 1.0), 1.0);
}
`;
