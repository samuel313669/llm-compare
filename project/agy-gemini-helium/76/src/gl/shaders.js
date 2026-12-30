// Custom GLSL ES 3.00 shaders for Nocturnal Foundry / Obsidian Lithography art direction.

export const HARDWARE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aTag;

uniform mat4 uModel;
uniform mat4 uVP;
uniform float uFlatten; // 0 = true 3D, 1 = compressed lithography relief plan

out vec3 vWorldPos;
out vec3 vWorldNrm;
out vec3 vLocalPos;
out vec2 vUv;
out vec4 vTag;

void main() {
  vec3 pos = aPos;
  // Subtle height flattening toward orthographic blueprint/city plan at end of Ch. 01
  pos.y = mix(pos.y, pos.y * 0.08, uFlatten);
  vec4 wp = uModel * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNrm = normalize(mat3(uModel) * aNrm);
  vLocalPos = aPos;
  vUv = aUv;
  vTag = aTag;
  gl_Position = uVP * wp;
}
`;

export const HARDWARE_INSTANCED_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aTag;
layout(location = 4) in vec4 iPosScale;   // xyz pos, w uniform/height scale
layout(location = 5) in vec4 iMeta;       // x phase, y baseHeat, z laneId, w matOverride

uniform mat4 uVP;
uniform mat4 uParent;
uniform float uTime;
uniform float uMode;       // 0 = static rack/hall, 1 = compute core array
uniform float uFeedBias;   // -1 starvation .. 0 balanced .. +1 saturation
uniform float uWavePhase;  // task shard impact wave
uniform vec3 uCursorWorld;
uniform float uCursorActive;

out vec3 vWorldPos;
out vec3 vWorldNrm;
out vec3 vLocalPos;
out vec2 vUv;
out vec4 vTag;
out float vBoost;

void main() {
  vec3 p = aPos;
  vec3 center = iPosScale.xyz;
  float boost = 0.0;

  if (uMode > 0.5) {
    float distC = length(center.xz - uCursorWorld.xz);
    float cursorLift = uCursorActive * exp(-distC * distC * 0.25);

    // Compute wave: starvation on one side vs saturation on the other or rippling outward
    float waveArg = length(center.xz) * 0.48 - uWavePhase * 6.0;
    float impact = exp(-waveArg * waveArg * 1.4);

    // Starvation-vs-Saturation spatial tide across X axis
    float tide = smoothstep(-0.35, 0.35, sin(center.x * 0.42 - uTime * 0.85) + uFeedBias * 1.35);
    float h = max(0.18, iPosScale.w * (0.45 + 0.9 * tide + 1.4 * impact + 0.75 * cursorLift));
    p.y *= h;
    p.y += (h - 1.0) * 0.08 + impact * 0.14;
    boost = clamp(tide * 0.85 + impact * 1.35 + cursorLift * 0.9, 0.0, 2.0);
  } else {
    // Architectural rack / hall instances: wave cascading down corridor
    float corridorWave = 0.5 + 0.5 * sin(center.z * 0.18 - uTime * 1.45 + iMeta.x * 6.2831);
    float pulse = pow(corridorWave, 3.0);
    boost = pulse * (0.65 + 0.55 * clamp(uFeedBias + 0.5, 0.0, 1.5));
  }

  vec4 wp = uParent * vec4(p + center, 1.0);
  vWorldPos = wp.xyz;
  vWorldNrm = normalize(mat3(uParent) * aNrm);
  vLocalPos = aPos;
  vUv = aUv;
  vTag = aTag;
  if (iMeta.w > 0.0) {
    vTag.x = iMeta.w;
  }
  vBoost = boost;
  gl_Position = uVP * wp;
}
`;

export const HARDWARE_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNrm;
in vec3 vLocalPos;
in vec2 vUv;
in vec4 vTag;

uniform sampler2D uDieTex;
uniform sampler2D uInterposerTex;
uniform sampler2D uSubstrateTex;
uniform sampler2D uRackTex;

uniform vec3 uCamPos;
uniform float uTime;
uniform float uCityGlow;       // 0..1 lithographic city luminescence
uniform float uSeamPulse;      // 0..1 intensity along NV-HBI seam
uniform float uFeedBias;       // -1 starve .. 0 wave .. +1 flood
uniform float uStarveWave;     // 0..1 enable dramatic half-die starvation contrast
uniform float uThermalMix;     // 0..1 liquid cooling & heat return intensity
uniform float uOpacity;

uniform vec3 uCursorWorld;
uniform float uCursorActive;

uniform float uClipEnabled;
uniform float uClipPos;
uniform vec3 uClipNormal;

out vec4 fragColor;

// Subtle iridescent thin-film soap/wafer interferometry color
vec3 thinFilm(float ndv, float phase) {
  float k = clamp(1.0 - ndv, 0.0, 1.0);
  float t = k * 3.8 + phase;
  vec3 c;
  c.r = 0.52 + 0.42 * cos(6.2831 * (t + 0.08));
  c.g = 0.55 + 0.36 * cos(6.2831 * (t + 0.34));
  c.b = 0.62 + 0.36 * cos(6.2831 * (t + 0.62));
  return mix(vec3(0.08, 0.14, 0.18), c, smoothstep(0.18, 0.95, k));
}

void main() {
  float matId = vTag.x;
  float emW = vTag.y;

  // Real-time solid cross-section clipping plane
  float clipDist = 100.0;
  if (uClipEnabled > 0.5) {
    clipDist = dot(vWorldPos, uClipNormal) - uClipPos;
    if (clipDist > 0.0) discard;
  }

  vec3 N = normalize(vWorldNrm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.2);

  // Studio gallery lighting: cool skylight key, warm burnished copper rim, faint emerald under-bounce
  vec3 L1 = normalize(vec3(0.55, 0.82, 0.62));
  vec3 L2 = normalize(vec3(-0.78, 0.35, -0.58));
  vec3 L3 = normalize(vec3(0.1, -0.65, 0.72));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0);
  float diff3 = max(dot(N, L3), 0.0);

  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  // Interactive cursor grazing raking light
  vec3 cDir = uCursorWorld - vWorldPos;
  float cDist = length(cDir);
  vec3 Lc = cDir / max(cDist, 0.001);
  float cursorAtten = uCursorActive * exp(-cDist * cDist * 0.075);
  float diffC = max(dot(N, Lc), 0.0) * cursorAtten;
  float specC = pow(max(dot(N, normalize(Lc + V)), 0.0), 36.0) * cursorAtten;

  vec3 baseCol = vec3(0.06, 0.07, 0.09);
  vec3 specCol = vec3(0.32, 0.36, 0.40);
  float shininess = 48.0;
  vec3 emission = vec3(0.0);

  // Cut-face hatching glow on inner walls / narrow slice bevel
  if (uClipEnabled > 0.5 && (!gl_FrontFacing || clipDist > -0.085)) {
    float stripe = smoothstep(0.35, 0.55, sin((vWorldPos.y * 55.0 + vWorldPos.z * 28.0)));
    float strata = smoothstep(0.45, 0.75, sin(vWorldPos.y * 120.0));
    vec3 copper = vec3(0.95, 0.68, 0.34);
    vec3 lime = vec3(0.55, 0.88, 0.16);
    float edgeBand = 1.0 - smoothstep(0.0, 0.085, -clipDist);
    vec3 cutCol = mix(copper * 0.45, lime * 0.75, strata * 0.55) * (0.65 + 0.55 * stripe);
    cutCol += copper * edgeBand * 1.15;
    fragColor = vec4(cutCol, uOpacity);
    return;
  }

  // Material branching by tag ID
  if (matId < 0.5) {
    // 0: Matte obsidian organic PCB substrate
    vec4 tex = texture(uSubstrateTex, vUv * 2.0);
    baseCol = tex.rgb * 0.65;
    specCol = vec3(0.24, 0.20, 0.14);
    shininess = 32.0;
    float glint = smoothstep(0.25, 0.5, tex.r - tex.b * 0.6);
    emission += vec3(0.75, 0.48, 0.18) * glint * 0.14;
  } else if (matId < 1.5) {
    // 1: Blackwell Compute Die Silicon (deep mirror wafer + thin-film diffraction + glowing nocturnal city map)
    vec4 tex = texture(uDieTex, vUv);
    vec3 irid = thinFilm(ndv, vWorldPos.x * 0.25 + vWorldPos.z * 0.18 + uTime * 0.06);
    baseCol = mix(vec3(0.025, 0.036, 0.048), tex.rgb * 0.34, 0.55);
    baseCol += irid * 0.18;
    specCol = mix(vec3(0.38, 0.54, 0.60), irid * 1.1, 0.55);
    shininess = 108.0;

    // Spatial starvation vs saturation tide across dies
    float tide = 1.0;
    if (uStarveWave > 0.01) {
      float waveX = sin(vWorldPos.x * 1.05 - uTime * 0.95);
      float starveMask = smoothstep(-0.30, 0.36, waveX + uFeedBias * 1.2);
      tide = mix(1.0, 0.05 + 1.25 * starveMask, uStarveWave);
    }

    float cityMask = smoothstep(0.36, 0.90, tex.a);
    float pulse = 0.72 + 0.28 * sin(uTime * 1.8 + vUv.x * 16.0 - vUv.y * 10.0);
    vec3 cityTint = tex.rgb * vec3(0.85, 1.05, 0.95);
    emission += cityTint * cityMask * uCityGlow * (0.22 + 0.78 * emW) * pulse * tide;

    // Traveling phosphor data wave radiating from outer HBM edges inward toward the central seam
    float edgeWave = sin(abs(vWorldPos.x) * 4.5 + uTime * 3.1);
    float ribbonGlow = pow(max(edgeWave, 0.0), 12.0);
    emission += vec3(0.42, 0.90, 0.22) * ribbonGlow * cityMask * 0.58 * tide * uCityGlow;

    // Cursor awakens local silicon districts!
    emission += mix(vec3(0.50, 0.92, 0.12), vec3(0.95, 0.70, 0.32), 0.28) * cursorAtten * cityMask * 1.2;
  } else if (matId < 2.5) {
    // 2: HBM3e stratified memory tower
    float strata = 0.5 + 0.5 * sin(vLocalPos.y * 175.0 + vUv.y * 28.0);
    float edge = smoothstep(0.08, 0.26, strata);
    vec3 irid = thinFilm(ndv, vLocalPos.y * 5.0 + uTime * 0.05);
    baseCol = mix(vec3(0.025, 0.04, 0.06), vec3(0.08, 0.14, 0.20), edge) + irid * 0.12;
    specCol = vec3(0.44, 0.74, 0.88);
    shininess = 120.0;
    float flowUp = pow(max(sin(vUv.y * 14.0 - uTime * 2.2 + vWorldPos.z * 0.8), 0.0), 9.0);
    emission += vec3(0.24, 0.76, 0.94) * (0.12 * edge + 0.58 * flowUp * emW);
  } else if (matId < 3.5) {
    // 3: Rich Burnished Bronze-Copper (dark warm metallic, never flat beige!)
    float brush = 0.5 + 0.5 * sin(vUv.x * 90.0 + vUv.y * 6.0);
    baseCol = mix(vec3(0.26, 0.15, 0.06), vec3(0.52, 0.32, 0.13), brush * 0.38 + 0.28);
    specCol = vec3(0.98, 0.74, 0.40);
    shininess = 88.0;
    float powerFlow = pow(max(sin(vWorldPos.y * 2.2 + vUv.x * 10.0 - uTime * 2.8), 0.0), 12.0);
    emission += vec3(0.92, 0.58, 0.18) * (0.04 + emW * 0.26 * powerFlow);
  } else if (matId < 4.5) {
    // 4: CoWoS-L Silicon Interposer
    vec4 tex = texture(uInterposerTex, vUv);
    baseCol = mix(vec3(0.03, 0.05, 0.065), tex.rgb * 0.52, 0.75);
    specCol = vec3(0.46, 0.58, 0.62);
    shininess = 78.0;
    float travel = pow(max(sin(vWorldPos.x * 5.2 - sign(vWorldPos.x) * uTime * 3.4), 0.0), 9.0);
    float traceMask = smoothstep(0.18, 0.55, tex.r + tex.b * 0.8);
    emission += mix(vec3(0.28, 0.76, 0.94), vec3(0.86, 0.58, 0.24), tex.r) * traceMask * (0.14 + 0.72 * travel * emW);
  } else if (matId < 5.5) {
    // 5: Brushed Anodized Obsidian-Graphite / Rack Housing
    vec4 tex = texture(uRackTex, vUv);
    baseCol = mix(vec3(0.045, 0.055, 0.068), tex.rgb * 0.68, clamp(emW + 0.25, 0.0, 1.0));
    specCol = vec3(0.32, 0.38, 0.44);
    shininess = 52.0;
    float led = smoothstep(0.42, 0.85, tex.g - tex.r * 0.45);
    float pulse = 0.55 + 0.45 * sin(uTime * 2.4 + vWorldPos.y * 2.8 + vWorldPos.z * 0.7);
    emission += vec3(0.52, 0.90, 0.14) * led * pulse * (0.45 + emW * 0.95);
  } else if (matId < 6.5) {
    // 6: Cryo-Cerulean Liquid Supply Manifold
    baseCol = vec3(0.05, 0.18, 0.28);
    specCol = vec3(0.70, 0.94, 1.0);
    shininess = 128.0;
    float stream = 0.5 + 0.5 * sin(vWorldPos.y * 3.0 + vUv.y * 10.0 + uTime * 3.8);
    emission += vec3(0.22, 0.76, 0.96) * (0.24 + 0.82 * pow(stream, 3.0)) * (0.4 + 0.6 * uThermalMix);
  } else if (matId < 7.5) {
    // 7: Warm Amber-Crimson Thermal Return Manifold
    baseCol = vec3(0.22, 0.08, 0.04);
    specCol = vec3(1.0, 0.66, 0.40);
    shininess = 110.0;
    float stream = 0.5 + 0.5 * sin(vWorldPos.y * 3.0 - vUv.y * 10.0 - uTime * 3.2);
    emission += vec3(0.95, 0.36, 0.12) * (0.22 + 0.86 * pow(stream, 3.0)) * (0.4 + 0.6 * uThermalMix);
  } else if (matId < 8.5) {
    // 8: Phosphor Emerald Compute Core / Luminous Signal Block
    baseCol = vec3(0.08, 0.18, 0.03);
    specCol = vec3(0.78, 1.0, 0.52);
    shininess = 96.0;
    emission += vec3(0.50, 0.90, 0.12) * (0.55 + 0.65 * emW);
  } else if (matId < 9.5) {
    // 9: Satin Titanium-Graphite Grace CPU Monolith
    float brush = 0.5 + 0.5 * sin(vUv.x * 140.0 + vUv.y * 8.0);
    baseCol = mix(vec3(0.18, 0.21, 0.25), vec3(0.32, 0.36, 0.41), brush * 0.45);
    specCol = vec3(0.78, 0.84, 0.90);
    shininess = 96.0;
    emission += vec3(0.32, 0.68, 0.86) * 0.08 * emW;
  } else {
    // 10: NV-HBI Stitch Seam Bridge (ultra-dense twin-die crossing pulse)
    float stripes = pow(max(sin(vWorldPos.z * 26.0 + uTime * 1.4), 0.0), 4.0);
    float shuttle = pow(max(sin(vWorldPos.x * 16.0 - uTime * 5.2), 0.0), 6.0);
    float shuttleBack = pow(max(sin(vWorldPos.x * 16.0 + uTime * 4.4), 0.0), 6.0);
    baseCol = vec3(0.08, 0.12, 0.14);
    specCol = vec3(0.98, 0.78, 0.44);
    shininess = 118.0;
    vec3 seamCol = mix(vec3(0.94, 0.62, 0.24), vec3(0.52, 0.94, 0.16), shuttle);
    emission += seamCol * (0.28 + 1.1 * stripes * (0.35 + 0.8 * shuttle + 0.65 * shuttleBack)) * uSeamPulse;
  }

  // Combine gallery lighting (dramatic nocturnal key-to-rim ratio)
  vec3 ambient = baseCol * vec3(0.20, 0.23, 0.28);
  vec3 keyLight = baseCol * diff1 * vec3(0.94, 0.97, 1.0) * 0.95;
  vec3 rimLight = baseCol * diff2 * vec3(0.98, 0.68, 0.36) * 0.76;
  vec3 bounce = baseCol * diff3 * vec3(0.22, 0.42, 0.28) * 0.28;

  float s1 = pow(max(dot(N, H1), 0.0), shininess);
  float s2 = pow(max(dot(N, H2), 0.0), shininess * 0.65);

  vec3 col = ambient + keyLight + rimLight + bounce;
  col += specCol * (s1 * 0.82 + s2 * vec3(1.0, 0.68, 0.36) * 0.48);
  col += fresnel * mix(vec3(0.26, 0.42, 0.54), vec3(0.84, 0.56, 0.26), 0.38) * 0.34;
  col += (baseCol * 1.1 + specCol * 0.65) * diffC * 0.8 + specCol * specC * 1.1;
  col += emission;

  // Subtle atmospheric obsidian haze in far distance (Data Center depth!)
  float camDist = length(uCamPos - vWorldPos);
  float fog = smoothstep(14.0, 56.0, camDist);
  col = mix(col, vec3(0.020, 0.026, 0.036), fog * 0.76);

  fragColor = vec4(col, uOpacity);
}
`;

// Variant fragment shader for instanced compute cores & racks receiving per-instance vBoost.
export const HARDWARE_INSTANCED_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNrm;
in vec3 vLocalPos;
in vec2 vUv;
in vec4 vTag;
in float vBoost;

uniform sampler2D uRackTex;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uOpacity;
uniform float uMode;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vWorldNrm);
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.2);

  vec3 L1 = normalize(vec3(0.45, 0.85, 0.55));
  vec3 L2 = normalize(vec3(-0.75, 0.35, -0.52));
  float d1 = max(dot(N, L1), 0.0);
  float d2 = max(dot(N, L2), 0.0);
  float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), 76.0);

  vec3 col;
  if (uMode > 0.5) {
    // Instanced compute core monolith pillar: dramatic obsidian idle vs vivid phosphor active!
    float topFace = smoothstep(0.68, 0.96, N.y);
    vec3 idleCol = vec3(0.032, 0.044, 0.058);
    float act = pow(clamp(vBoost * 0.65, 0.0, 1.0), 1.65);
    vec3 activeCol = mix(vec3(0.32, 0.78, 0.10), vec3(0.84, 0.98, 0.42), clamp(vBoost - 1.0, 0.0, 1.0));
    vec3 copperEdge = vec3(0.68, 0.42, 0.18);

    col = idleCol * (0.28 + d1 * 0.85 + d2 * vec3(0.88, 0.58, 0.30) * 0.45);
    col += mix(copperEdge * 0.25, activeCol * 1.15, topFace) * act * 0.95;
    col += vec3(0.65, 0.92, 0.50) * spec * 0.42 * (0.25 + act * 0.75);
    col += fresnel * vec3(0.20, 0.56, 0.38) * 0.22;
  } else {
    // Instanced rack / colonnade tower
    float matId = vTag.x;
    vec4 tex = texture(uRackTex, vUv);
    if (matId > 2.5 && matId < 3.5) {
      // Rich bronze-copper NVLink switch belt / rear spine
      col = vec3(0.34, 0.20, 0.08) * (0.32 + d1 * 0.88 + d2 * 0.45);
      col += vec3(0.88, 0.56, 0.22) * (0.08 + vBoost * 0.36 + spec * 0.55);
    } else if (matId > 5.5 && matId < 6.5) {
      col = vec3(0.08, 0.34, 0.50) + vec3(0.26, 0.78, 0.96) * (0.28 + 0.65 * vBoost);
    } else if (matId > 6.5 && matId < 7.5) {
      col = vec3(0.38, 0.12, 0.05) + vec3(0.95, 0.38, 0.12) * (0.28 + 0.72 * vBoost);
    } else {
      vec3 base = mix(vec3(0.04, 0.052, 0.068), tex.rgb * 0.68, 0.65);
      col = base * (0.30 + d1 * 0.92 + d2 * vec3(0.88, 0.62, 0.34) * 0.42);
      float led = smoothstep(0.42, 0.82, tex.g - tex.r * 0.4);
      col += vec3(0.52, 0.90, 0.14) * led * (0.4 + vBoost * 1.45);
      col += vec3(0.42, 0.54, 0.64) * spec * 0.38;
    }
    col += fresnel * vec3(0.28, 0.44, 0.56) * 0.25;
  }

  float camDist = length(uCamPos - vWorldPos);
  float fog = smoothstep(14.0, 56.0, camDist);
  col = mix(col, vec3(0.018, 0.024, 0.034), fog * 0.80);

  fragColor = vec4(col, uOpacity);
}
`;

// Emissive traveling pulse ribbon shader (HBM streams, NVLink bridges, Tensor warp/weft, power & cooling).
export const FLOW_RIBBON_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aTag; // x: colorType, y: speed, z: phase, w: widthScale

uniform mat4 uModel;
uniform mat4 uVP;
uniform float uTime;
uniform float uWarpAmp;
uniform vec3 uCursorWorld;
uniform float uCursorActive;

out vec2 vUv;
out vec4 vTag;
out vec3 vWorldPos;

void main() {
  vec3 pos = aPos;
  if (uWarpAmp > 0.001) {
    float wave = sin(aUv.x * 10.0 + uTime * 2.2 + aTag.z * 6.2831) * 0.06 * uWarpAmp;
    pos.y += wave;
  }
  vec4 wp = uModel * vec4(pos, 1.0);
  if (uCursorActive > 0.01 && uWarpAmp > 0.001) {
    float d = length(wp.xyz - uCursorWorld);
    wp.y += exp(-d * d * 0.45) * 0.28 * uCursorActive;
  }
  vWorldPos = wp.xyz;
  vUv = aUv;
  vTag = aTag;
  gl_Position = uVP * wp;
}
`;

export const FLOW_RIBBON_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vTag;
in vec3 vWorldPos;

uniform float uTime;
uniform float uOpacity;
uniform float uFeedBias;
uniform float uPulseScale;
uniform float uClipEnabled;
uniform float uClipPos;
uniform vec3 uClipNormal;

out vec4 fragColor;

void main() {
  if (uClipEnabled > 0.5 && dot(vWorldPos, uClipNormal) - uClipPos > 0.0) discard;

  float colorType = vTag.x;
  float speed = vTag.y;
  float phase = vTag.z;

  // Crisp feathered center edge along ribbon width
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float core = pow(max(across, 0.0), 1.4);

  // Repeating light packet pulse along arc length
  float pArg = fract(vUv.x * 2.0 - uTime * speed + phase);
  float head = smoothstep(0.18, 0.88, pArg) * (1.0 - smoothstep(0.88, 0.99, pArg));
  float trail = exp(-pow(1.0 - pArg, 2.0) * 8.0) * 0.55;
  float density = 0.22 + (head * 1.4 + trail) * uPulseScale;

  // Palette lock matching Nocturnal Foundry
  vec3 cCyan = vec3(0.32, 0.82, 0.96);
  vec3 cLime = vec3(0.56, 0.92, 0.16);
  vec3 cGold = vec3(0.96, 0.72, 0.34);
  vec3 cHeat = vec3(0.98, 0.42, 0.18);
  vec3 cWhite = vec3(0.96, 0.94, 0.86);

  vec3 tint = cLime;
  if (colorType < 0.5) tint = cCyan;
  else if (colorType < 1.5) tint = cLime;
  else if (colorType < 2.5) tint = cGold;
  else if (colorType < 3.5) tint = cHeat;
  else tint = cWhite;

  // Respond gracefully to starvation/saturation bias
  float feed = clamp(0.65 + uFeedBias * 0.55, 0.16, 1.35);
  float alpha = core * clamp(density * feed, 0.0, 1.0) * uOpacity;
  vec3 outCol = mix(tint, cWhite, head * 0.45) * alpha * 1.25;
  fragColor = vec4(outCol, alpha);
}
`;

// GPU Particle system for shattered task shards, tensor spark nodes, and atmospheric cleanroom motes.
export const PARTICLE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aSeed;    // random seed xyz
layout(location = 1) in vec4 aParams;  // x size, y speed, z phase, w kind (0 mote, 1 shard, 2 spark)

uniform mat4 uVP;
uniform float uTime;
uniform float uScale;
uniform float uBurst;
uniform vec3 uOrigin;
uniform vec3 uSpread;
uniform float uPixelRatio;

out float vKind;
out float vAlpha;
out float vFlash;

void main() {
  float kind = aParams.w;
  vec3 p = uOrigin + (aSeed - 0.5) * uSpread;

  if (kind < 0.5) {
    // Gentle atmospheric cleanroom motes drifting upward
    p.y += mod(uTime * aParams.y * 0.35 + aParams.z * 10.0, uSpread.y) - uSpread.y * 0.5;
    p.x += sin(uTime * 0.4 + aParams.z * 6.28) * 0.25;
    vAlpha = 0.22 + 0.24 * sin(uTime * 1.1 + aParams.z * 12.0);
    vFlash = 0.2;
  } else if (kind < 1.5) {
    // Ballistic task-shattering shards launching from central slab to compute field
    float t = fract(uBurst + aParams.z * 0.45);
    float ease = 1.0 - pow(1.0 - t, 3.0);
    vec2 radial = normalize(aSeed.xz - 0.5 + vec2(0.001));
    float dist = length(aSeed.xz - 0.5) * uSpread.x;
    p.x = uOrigin.x + radial.x * dist * ease;
    p.z = uOrigin.z + radial.y * dist * ease;
    p.y = uOrigin.y + sin(t * 3.14159) * (1.8 + aSeed.y * 1.6) * (1.0 - ease * 0.35);
    vAlpha = sin(t * 3.14159);
    vFlash = pow(max(0.0, 1.0 - abs(t - 0.55) * 4.0), 2.0);
  } else {
    // Tensor matrix intersection / attention spark pulse
    float pulse = 0.5 + 0.5 * sin(uTime * aParams.y * 2.5 + aParams.z * 15.0);
    p.y += sin(uTime * 1.2 + aParams.z * 6.28) * 0.14;
    vAlpha = pow(pulse, 3.0);
    vFlash = pulse;
  }

  vec4 clip = uVP * vec4(p, 1.0);
  gl_Position = clip;
  float size = aParams.x * uScale * uPixelRatio / max(clip.w, 1.2);
  gl_PointSize = clamp(size, 1.5, 28.0);
  vKind = kind;
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;

in float vKind;
in float vAlpha;
in float vFlash;

uniform float uOpacity;

out vec4 fragColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float glow = pow(1.0 - d, 2.0);

  vec3 col;
  if (vKind < 0.5) {
    col = vec3(0.55, 0.72, 0.80);
  } else if (vKind < 1.5) {
    col = mix(vec3(0.56, 0.92, 0.18), vec3(0.98, 0.94, 0.78), vFlash);
  } else {
    col = mix(vec3(0.96, 0.74, 0.34), vec3(0.66, 0.96, 0.32), vFlash);
  }
  float a = glow * vAlpha * uOpacity;
  fragColor = vec4(col * a * 1.3, a);
}
`;

// Architectural dark reflective hall floor with glowing aisle ribs and tile joints.
export const FLOOR_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aTag;

uniform mat4 uModel;
uniform mat4 uVP;

out vec3 vWorldPos;
out vec2 vUv;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vUv = aUv;
  gl_Position = uVP * wp;
}
`;

export const FLOOR_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUv;

uniform sampler2D uFloorTex;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uOpacity;
uniform float uIsHall;

out vec4 fragColor;

void main() {
  vec4 tex = texture(uFloorTex, vUv * 6.0);
  float dist = length(vWorldPos.xz - uCamPos.xz);
  float radialFade = 1.0 - smoothstep(10.0, 44.0, dist);

  vec3 col = tex.rgb * 0.78;
  // Subtle overhead reflection streaks aligned with the twin-die central aisle (x=0)
  float aisle = exp(-vWorldPos.x * vWorldPos.x * 0.35);
  float wave = 0.5 + 0.5 * sin(vWorldPos.z * 0.25 - uTime * 1.45);
  float railGlow = exp(-pow(abs(vWorldPos.x) - 2.4, 2.0) * 6.5);

  if (uIsHall > 0.5) {
    col += vec3(0.24, 0.74, 0.90) * railGlow * (0.35 + 0.55 * wave);
    col += vec3(0.46, 0.84, 0.16) * aisle * pow(wave, 4.0) * 0.22;
    col += vec3(0.88, 0.58, 0.24) * exp(-pow(abs(vWorldPos.x) - 5.2, 2.0) * 1.8) * 0.14;
  } else {
    // Subtle dark gallery pedestal plane reflecting subtle copper & emerald glow under B200
    col = vec3(0.025, 0.032, 0.042);
    float ring = exp(-pow(length(vWorldPos.xz) - 3.6, 2.0) * 12.0);
    col += vec3(0.82, 0.62, 0.34) * ring * 0.12;
  }

  col *= radialFade;
  fragColor = vec4(col, uOpacity * radialFade);
}
`;

// Post-processing shaders: bright extract + separable Gaussian blur + final composite
// (precision quantization / Bayer dither / halftone / microscale block rescaling / optical loupe!)
export const QUAD_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
out vec4 fragColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(0.46, 1.02, luma);
  fragColor = vec4(c * soft, 1.0);
}
`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.2307).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.2307).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uChroma;

// Chapter 04 Live Precision Quantization & Microscaling (applied directly to the real 3D B200 frame!)
uniform float uQuantMix;       // 0..1 blend into precision plate view
uniform float uQuantLevel;     // 0 smooth .. 1 ultra-coarse few-tone lithography
uniform float uMicroscaleMix;  // 0..1 enable per-block local dynamic range rescaling
uniform float uCurtainX;       // 0..1 horizontal divider curtain (left = crude, right = microscaled)
uniform float uTileCols;       // e.g. 16.0

// Optical Lithography Loupe ("棱镜观察窗" — renders etched blueprint trace view inside lens!)
uniform float uLoupeEnabled;
uniform vec2 uLoupePos;        // normalized 0..1
uniform float uLoupeRadius;    // normalized height-relative radius

out vec4 fragColor;

float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int idx = y * 4 + x;
  float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

float lumaOf(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Unified Obsidian Lithography color ramp for posterized precision states
vec3 lithoPalette(float q) {
  vec3 c0 = vec3(0.032, 0.039, 0.055); // deep obsidian
  vec3 c1 = vec3(0.16, 0.24, 0.28);    // etched steel-teal
  vec3 c2 = vec3(0.62, 0.44, 0.24);    // burnished bronze
  vec3 c3 = vec3(0.55, 0.88, 0.16);    // phosphor emerald
  vec3 c4 = vec3(0.94, 0.91, 0.84);    // archival vellum ivory
  if (q < 0.25) return mix(c0, c1, q * 4.0);
  if (q < 0.55) return mix(c1, c2, (q - 0.25) / 0.30);
  if (q < 0.82) return mix(c2, c3, (q - 0.55) / 0.27);
  return mix(c3, c4, (q - 0.82) / 0.18);
}

vec3 acesTone(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(1.0, uResolution.y);

  // Subtle chromatic dispersion during rapid zoom transitions
  vec2 centerDelta = uv - 0.5;
  float cAmt = uChroma * 0.0045;
  vec3 raw;
  raw.r = texture(uSceneTex, uv + centerDelta * cAmt).r;
  raw.g = texture(uSceneTex, uv).g;
  raw.b = texture(uSceneTex, uv - centerDelta * cAmt).b;
  vec3 bloom = texture(uBloomTex, uv).rgb;
  vec3 beauty = raw + bloom * 0.46;

  vec3 col = beauty;

  // Chapter 04: Real-time live precision quantization + block-level microscaling on the B200 artwork!
  if (uQuantMix > 0.001) {
    // Framed exhibition plate crop (keeps navigation margins clean and sculptural)
    float plateMask = smoothstep(0.08, 0.10, uv.x) * (1.0 - smoothstep(0.90, 0.92, uv.x))
                    * smoothstep(0.11, 0.13, uv.y) * (1.0 - smoothstep(0.87, 0.89, uv.y));
    float plateEdge = (plateMask > 0.01 && plateMask < 0.99) ? 1.0 : 0.0;

    // Slight pixel block coarsening as precision drops
    float pixelScale = mix(1.0, 6.2, pow(uQuantLevel, 1.8));
    vec2 cellGrid = uResolution / pixelScale;
    vec2 qUv = (floor(uv * cellGrid) + 0.5) / cellGrid;
    vec3 src = texture(uSceneTex, qUv).rgb + texture(uBloomTex, qUv).rgb * 0.20;
    float lum = clamp(lumaOf(src) * 1.15, 0.0, 1.0);

    // Coarse global quantization (left side of curtain)
    float levels = mix(24.0, 2.8, pow(uQuantLevel, 0.72));
    float dither = (bayer4(gl_FragCoord.xy / max(1.0, pixelScale * 0.75)) - 0.5) / levels;
    // Halftone dot screen rises smoothly in mid-low precision
    vec2 htCell = fract(uv * vec2(aspect * 56.0, 56.0)) - 0.5;
    float htDot = smoothstep(0.54 * (1.0 - lum), 0.54 * (1.0 - lum) - 0.18, length(htCell));
    float qGlobal = floor(clamp(lum + dither * 1.35, 0.0, 0.999) * levels) / max(1.0, levels - 1.0);
    float qMixed = mix(qGlobal, qGlobal * (0.72 + 0.28 * (1.0 - htDot)), smoothstep(0.32, 0.78, uQuantLevel));
    vec3 crudeCol = mix(src * 0.42 + lithoPalette(qMixed) * 0.78, lithoPalette(qMixed), smoothstep(0.18, 0.78, uQuantLevel));

    // Per-block Microscaling (right side of curtain): sample local cell min/max so few bits keep crisp detail!
    vec2 tileDims = vec2(uTileCols, floor(uTileCols / max(0.5, aspect)));
    vec2 tileIdx = floor(uv * tileDims);
    vec2 tileLocal = fract(uv * tileDims);
    vec2 t0 = (tileIdx + vec2(0.16, 0.16)) / tileDims;
    vec2 t1 = (tileIdx + vec2(0.84, 0.16)) / tileDims;
    vec2 t2 = (tileIdx + vec2(0.16, 0.84)) / tileDims;
    vec2 t3 = (tileIdx + vec2(0.84, 0.84)) / tileDims;
    vec2 tc = (tileIdx + vec2(0.50, 0.50)) / tileDims;

    float l0 = lumaOf(texture(uSceneTex, t0).rgb) * 1.15;
    float l1 = lumaOf(texture(uSceneTex, t1).rgb) * 1.15;
    float l2 = lumaOf(texture(uSceneTex, t2).rgb) * 1.15;
    float l3 = lumaOf(texture(uSceneTex, t3).rgb) * 1.15;
    float lc = lumaOf(texture(uSceneTex, tc).rgb) * 1.15;

    float bMin = min(min(l0, l1), min(min(l2, l3), lc));
    float bMax = max(max(l0, l1), max(max(l2, l3), lc));
    float bSpan = max(bMax - bMin, 0.08);
    float normLum = clamp((lumaOf(texture(uSceneTex, uv).rgb) * 1.15 - bMin) / bSpan, 0.0, 1.0);
    // Still few bits (4 steps per block!) yet razor-sharp local structure restored via shared block scale!
    float localLevels = 4.0;
    float qLocal = floor(clamp(normLum + (bayer4(gl_FragCoord.xy) - 0.5) * 0.18, 0.0, 0.999) * localLevels) / (localLevels - 1.0);
    float restoredLum = clamp(mix(bMin, bMax, qLocal) * 0.88 + qLocal * 0.16, 0.0, 1.0);
    vec3 microCol = mix(raw * 0.62 + lithoPalette(restoredLum) * 0.58, lithoPalette(restoredLum), 0.68);

    // Razor-thin brass tile grid lines showing each shared-scale group
    float gridBorder = step(tileLocal.x, 0.025) + step(0.975, tileLocal.x) + step(tileLocal.y, 0.032) + step(0.968, tileLocal.y);
    gridBorder = clamp(gridBorder, 0.0, 1.0);
    microCol = mix(microCol, vec3(0.86, 0.66, 0.34), gridBorder * 0.42);

    // Horizontal curtain blend separating uniform crude quantization vs block microscaling
    float curtainMask = smoothstep(uCurtainX - 0.008, uCurtainX + 0.008, uv.x) * uMicroscaleMix;
    vec3 plateCol = mix(crudeCol, microCol, curtainMask);

    // Crisp gold divider hairline along active curtain
    if (uMicroscaleMix > 0.05) {
      float divLine = exp(-pow(abs(uv.x - uCurtainX) * uResolution.x * 0.45, 2.0));
      plateCol += vec3(0.98, 0.80, 0.46) * divLine * 1.15;
    }

    // Subtle brass framing line around exhibition plate
    plateCol += vec3(0.82, 0.62, 0.34) * plateEdge * 0.55;
    col = mix(beauty, mix(beauty * 0.38, plateCol, plateMask), uQuantMix);
  }

  // Optical Lithography Loupe ("棱镜观察窗"): magnifies live silicon & reveals blueprint edge traces!
  if (uLoupeEnabled > 0.01) {
    vec2 dAspect = (uv - uLoupePos) * vec2(aspect, 1.0);
    float dist = length(dAspect);
    if (dist < uLoupeRadius) {
      vec2 insideUv = uLoupePos + (uv - uLoupePos) * 0.62; // 1.6× optical magnification
      // Subtle pincushion chromatic ring near glass rim
      float rimFactor = smoothstep(uLoupeRadius * 0.65, uLoupeRadius, dist);
      vec2 off = vec2(1.4) / uResolution;
      float gL = lumaOf(texture(uSceneTex, insideUv - vec2(off.x, 0.0)).rgb);
      float gR = lumaOf(texture(uSceneTex, insideUv + vec2(off.x, 0.0)).rgb);
      float gD = lumaOf(texture(uSceneTex, insideUv - vec2(0.0, off.y)).rgb);
      float gU = lumaOf(texture(uSceneTex, insideUv + vec2(0.0, off.y)).rgb);
      float edge = clamp(length(vec2(gR - gL, gU - gD)) * 6.5, 0.0, 1.0);

      vec3 magCol = texture(uSceneTex, insideUv).rgb;
      vec3 blueprint = vec3(0.03, 0.08, 0.12)
                     + vec3(0.38, 0.86, 0.98) * edge * 0.95
                     + vec3(0.95, 0.72, 0.34) * smoothstep(0.5, 0.95, edge) * 0.65
                     + magCol * 0.42;

      // Crosshair engraving inside optical lens
      float crossX = exp(-pow(abs(dAspect.x) * uResolution.y * 0.9, 2.0));
      float crossY = exp(-pow(abs(dAspect.y) * uResolution.y * 0.9, 2.0));
      float reticle = max(crossX, crossY) * (1.0 - smoothstep(0.0, 0.015, abs(dist - uLoupeRadius * 0.48)));
      blueprint += vec3(0.92, 0.72, 0.38) * reticle * 0.35;

      // Subtle glass bevel glow
      blueprint += vec3(0.66, 0.86, 0.96) * rimFactor * 0.25;
      col = mix(col, blueprint, uLoupeEnabled);
    }
    // Crisp thin brass outer ring
    float ring = exp(-pow((dist - uLoupeRadius) * uResolution.y * 0.65, 2.0));
    col += vec3(0.92, 0.72, 0.38) * ring * 0.95 * uLoupeEnabled;
  }

  // ACES Filmic Tone Mapping & Obsidian Gallery Grade
  col = acesTone(col * 1.08);

  // Subtle archival vignette framing the subject
  float vig = 1.0 - smoothstep(0.45, 1.18, length(centerDelta * vec2(1.08, 0.96)));
  col *= mix(0.66, 1.0, vig);

  // Subtle lithographic paper/film grain (never static noise band)
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 0.13) * 100.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * 0.018;

  fragColor = vec4(col, 1.0);
}
`;
