// Pure WebGL2 GLSL 300 es shader suite for high-key Japanese anime cel-shaded harbor diorama.

function compileShader(gl, type, src, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'unknown shader error';
    gl.deleteShader(sh);
    throw new Error(`[GLSL ${label}] ${log}\n${src}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}:vs`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}:fs`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'unknown link error';
    gl.deleteProgram(prog);
    throw new Error(`[LINK ${label}] ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uniforms = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(prog, name);
  }
  return { program: prog, uniforms };
}

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uModel;
uniform mat4 uLightVP;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}
`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

const CEL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec3 aCol;

uniform mat4 uModel;
uniform mat4 uVP;
uniform mat4 uLightVP;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSwayFreq;
uniform float uWindStrength;
uniform vec2 uWindDir;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec2 vUV;
out vec3 vCol;
out vec4 vLightSpace;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (uSwayAmp > 0.0) {
    float phase = wp.x * 0.45 + wp.z * 0.35 + uTime * uSwayFreq;
    float sway = (sin(phase) * 0.65 + sin(phase * 1.9 + 1.1) * 0.35) * uSwayAmp;
    float gust = uWindStrength * uSwayAmp * 1.65;
    wp.x += (sway * 0.55 + gust) * uWindDir.x;
    wp.z += (sway * 0.55 + gust) * uWindDir.y;
    wp.y += sin(phase * 1.3) * uSwayAmp * 0.12;
  }
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  vCol = aCol;
  vLightSpace = uLightVP * wp;
  gl_Position = uVP * wp;
}
`;

const CEL_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec2 vUV;
in vec3 vCol;
in vec4 vLightSpace;

uniform sampler2D uTex;
uniform sampler2D uShadowMap;
uniform vec3 uBaseColor;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uShadowTint;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uWetness;
uniform float uEmissive;
uniform vec3 uEmissiveColor;
uniform float uCaustics;
uniform float uClipY;
uniform float uClipSign;
uniform float uTime;
uniform vec2 uCloudCenter;
uniform float uCloudStrength;
uniform float uAlpha;
uniform float uDoubleSideLight;
uniform float uShadowBias;
uniform float uUnderwaterTint;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float causticPattern(vec2 p, float t) {
  vec2 uv1 = p * 1.35 + vec2(t * 0.34, -t * 0.21);
  vec2 uv2 = p * 1.85 - vec2(t * 0.25, t * 0.31);
  float a = sin(uv1.x * 3.1 + sin(uv1.y * 2.4 + t));
  float b = sin(uv2.y * 3.4 + cos(uv2.x * 2.2 - t * 0.8));
  float c = 0.5 + 0.5 * a * b;
  return smoothstep(0.66, 0.94, c);
}

float sampleShadow(vec4 lsPos, float ndl) {
  vec3 proj = lsPos.xyz / max(lsPos.w, 1e-5);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = max(uShadowBias * (1.0 - ndl), uShadowBias * 0.35);
  float sum = 0.0;
  vec2 texel = vec2(1.0 / 2048.0);
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel * 1.25).r;
      sum += (proj.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return sum / 9.0;
}

void main() {
  if (uClipSign != 0.0 && (vWorldPos.y - uClipY) * uClipSign < 0.0) discard;

  vec4 texCol = texture(uTex, vUV);
  vec3 albedo = texCol.rgb * vCol * uBaseColor;
  float alpha = texCol.a * uAlpha;
  if (alpha < 0.04) discard;

  vec3 N = normalize(vWorldNorm);
  if (uDoubleSideLight > 0.5 && !gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  float ndl = max(dot(N, L), 0.0);
  float sh = sampleShadow(vLightSpace, ndl);

  // Cloud shadow wave gliding across the diorama
  vec2 cd = (vWorldPos.xz - uCloudCenter) * vec2(0.11, 0.14);
  float cloudMask = exp(-dot(cd, cd)) * uCloudStrength;
  float sunVis = (1.0 - cloudMask * 0.62);

  // Anime high-key stepped cel shading bands (soft edges, lifted cool-teal shadow!)
  float rawLight = ndl * mix(0.28, 1.0, sh) * sunVis;
  float band1 = smoothstep(0.08, 0.16, rawLight);
  float band2 = smoothstep(0.46, 0.58, rawLight);
  float cel = mix(0.0, 0.58, band1) + mix(0.0, 0.42, band2);

  // Sky hemisphere bounce keeps shadows luminous and watercolor-airy
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambShadow = mix(uShadowTint, uSkyColor * 0.88, hemi * 0.64);
  vec3 litCol = mix(ambShadow, uSunColor * 1.03, cel * 0.88 + hemi * 0.12);

  // Keep overall high-key low-contrast anime feel
  vec3 col = albedo * litCol;

  // Wet surface soft specular sheen & sky reflection glaze (damp concrete / wet hulls)
  if (uWetness > 0.01) {
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(18.0, 52.0, uWetness));
    float celSpec = smoothstep(0.32, 0.54, spec) * sh * sunVis;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += uSunColor * celSpec * 0.24 * uWetness;
    col = mix(col, mix(col, uSkyColor * 1.04, 0.22 * uWetness), fres * 0.45 * uWetness);
    // Subtle damp darkening variation on flat upward surfaces
    float patchN = sin(vWorldPos.x * 0.85) * cos(vWorldPos.z * 0.72) * 0.5 + 0.5;
    col *= 1.0 - smoothstep(0.55, 0.9, patchN) * 0.055 * uWetness * max(N.y, 0.0);
  }

  // Soft anime Fresnel rim light
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.6) * smoothstep(0.1, 0.8, hemi + ndl * 0.4);
  col += uSkyColor * rim * 0.18 * (1.0 - cloudMask * 0.4);

  // Shimmering water caustics projected onto seawall, boat underside, cabin & warehouse ceilings!
  if (uCaustics > 0.01) {
    float cMask = causticPattern(vWorldPos.xz + vWorldPos.y * 0.4, uTime) * (1.0 - cloudMask * 0.55);
    col += vec3(0.92, 0.99, 0.94) * cMask * uCaustics * 0.36;
  }

  // Subtle turquoise tint for submerged seabed, barnacles, tires, anchor & fish
  if (uUnderwaterTint > 0.01 && vWorldPos.y < 0.02) {
    float depth = clamp(-vWorldPos.y / 2.6, 0.0, 1.0);
    float cFloor = causticPattern(vWorldPos.xz * 1.15, uTime) * (1.0 - cloudMask * 0.45);
    col += vec3(0.52, 0.96, 0.92) * cFloor * 0.24 * (1.0 - depth * 0.55);
    col = mix(col, vec3(0.16, 0.52, 0.59), depth * 0.42 * uUnderwaterTint);
  }

  // Soft emissive glow (radar, sonar, vending machine lightbox, lighthouse lantern)
  if (uEmissive > 0.001) {
    col = mix(col, albedo * uEmissiveColor * (1.0 + uEmissive * 0.5), clamp(uEmissive, 0.0, 1.0));
  }

  // High-key anime atmospheric distance fog
  float dist = length(vWorldPos - uCamPos);
  float fogF = smoothstep(uFogStart, uFogEnd, dist);
  col = mix(col, uFogColor, clamp(fogF, 0.0, 0.92));

  fragColor = vec4(col, alpha);
}
`;

const OUTLINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec3 aSmoothNorm;

uniform mat4 uModel;
uniform mat4 uVP;
uniform vec3 uCamPos;
uniform float uOutlineWidth;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSwayFreq;
uniform float uWindStrength;
uniform vec2 uWindDir;

out vec3 vWorldPos;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (uSwayAmp > 0.0) {
    float phase = wp.x * 0.45 + wp.z * 0.35 + uTime * uSwayFreq;
    float sway = (sin(phase) * 0.65 + sin(phase * 1.9 + 1.1) * 0.35) * uSwayAmp;
    float gust = uWindStrength * uSwayAmp * 1.65;
    wp.x += (sway * 0.55 + gust) * uWindDir.x;
    wp.z += (sway * 0.55 + gust) * uWindDir.y;
    wp.y += sin(phase * 1.3) * uSwayAmp * 0.12;
  }
  vec3 wn = normalize(mat3(uModel) * aSmoothNorm);
  float dist = length(uCamPos - wp.xyz);
  float w = uOutlineWidth * clamp(dist * 0.048, 0.38, 1.75);
  wp.xyz += wn * w;
  vWorldPos = wp.xyz;
  gl_Position = uVP * wp;
}
`;

const OUTLINE_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
uniform vec3 uOutlineColor;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uClipY;
uniform float uClipSign;
out vec4 fragColor;
void main() {
  if (uClipSign != 0.0 && (vWorldPos.y - uClipY) * uClipSign < 0.0) discard;
  float dist = length(vWorldPos - uCamPos);
  float fogF = smoothstep(uFogStart, uFogEnd, dist);
  vec3 col = mix(uOutlineColor, uFogColor, clamp(fogF * 0.92, 0.0, 0.92));
  fragColor = vec4(col, 1.0);
}
`;

const GLASS_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;
uniform mat4 uModel;
uniform mat4 uVP;
out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec2 vUV;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  gl_Position = uVP * wp;
}
`;

const GLASS_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec2 vUV;
uniform vec3 uCamPos;
uniform vec3 uTint;
uniform float uOpacity;
uniform vec3 uSunDir;
uniform float uRainDroplets;
uniform float uTime;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vWorldNorm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);

  // Clean anime diagonal window sheen streaks
  float diag = fract((vUV.x + vUV.y * 0.85) * 1.15);
  float streak1 = smoothstep(0.18, 0.21, diag) * (1.0 - smoothstep(0.28, 0.31, diag));
  float streak2 = smoothstep(0.35, 0.37, diag) * (1.0 - smoothstep(0.41, 0.43, diag));
  float sheen = (streak1 * 0.65 + streak2 * 0.42);

  // Raindrop glints clinging on clear umbrella / windows
  float drops = 0.0;
  if (uRainDroplets > 0.01) {
    vec2 g = floor(vUV * vec2(12.0, 12.0));
    vec2 f = fract(vUV * vec2(12.0, 12.0)) - 0.5;
    float h = fract(sin(dot(g, vec2(127.1, 311.7))) * 43758.5453);
    float d = length(f - vec2((h - 0.5) * 0.35, sin(uTime * 0.4 + h * 18.0) * 0.08));
    drops = smoothstep(0.16, 0.06, d) * step(0.55, h) * uRainDroplets;
  }

  vec3 H = normalize(normalize(uSunDir) + V);
  float spec = pow(max(dot(N, H), 0.0), 40.0) * 0.7;

  vec3 col = mix(uTint, vec3(0.96, 1.0, 1.0), clamp(sheen * 0.72 + spec + drops * 0.9, 0.0, 1.0));
  col += vec3(1.0, 0.95, 0.76) * drops * 0.55;
  float alpha = clamp(uOpacity + fres * 0.26 + sheen * 0.16 + drops * 0.35, 0.08, 0.68);
  fragColor = vec4(col, alpha);
}
`;

const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uVP;
uniform float uTime;
uniform float uGustPos;
uniform float uGustStrength;
uniform float uIsDistant;

out vec3 vWorldPos;
out vec2 vUV;
out vec4 vClipPos;
out float vWaveH;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float w1 = sin(wp.x * 0.92 + uTime * 1.15) * cos(wp.z * 0.78 + uTime * 0.92) * 0.035;
  float w2 = sin((wp.x * 0.7 - wp.z * 1.0) * 1.65 + uTime * 1.85) * 0.018;
  float gustDist = (wp.x * 0.7 + wp.z * 0.7) - uGustPos;
  float gustRipple = exp(-gustDist * gustDist * 0.18) * sin(gustDist * 7.5 - uTime * 6.0) * 0.022 * uGustStrength;
  float h = (w1 + w2 + gustRipple) * (uIsDistant > 0.5 ? 0.65 : 1.0);
  wp.y += h;
  vWorldPos = wp.xyz;
  vUV = aUV;
  vWaveH = h;
  vClipPos = uVP * wp;
  gl_Position = vClipPos;
}
`;

const WATER_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec2 vUV;
in vec4 vClipPos;
in float vWaveH;

uniform sampler2D uReflTex;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
uniform float uTime;
uniform float uIsDistant;
uniform float uRainStrength;
uniform float uGustPos;
uniform float uGustStrength;
uniform vec2 uCloudCenter;
uniform float uCloudStrength;
uniform vec3 uWakeBoat;   // xy = xz pos, z = active strength
uniform float uWakeYaw;
uniform vec4 uRipples[6]; // xy = center xz, z = phase 0..1, w = scale
uniform vec4 uBoatFoot[4]; // xy = xz, z = halfLen, w = yaw

out vec4 fragColor;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 p = vWorldPos.xz;
  // Screen-space UV for real reflection FBO sampling
  vec2 ndc = (vClipPos.xy / max(vClipPos.w, 1e-5)) * 0.5 + 0.5;

  // Multi-wave animated distortion slices for classic anime posterized reflections!
  float band = sin(p.y * 5.2 + uTime * 1.9 + sin(p.x * 2.1 - uTime * 1.1) * 1.1);
  float gustD = (p.x * 0.7 + p.y * 0.7) - uGustPos;
  float gustBand = exp(-gustD * gustD * 0.2) * uGustStrength;
  float microRipple = sin(p.x * 14.0 - p.y * 10.0 + uTime * 7.0) * gustBand * 0.012;

  vec2 reflUV = vec2(
    clamp(ndc.x + band * 0.008 + microRipple, 0.01, 0.99),
    clamp((1.0 - ndc.y) + cos(p.x * 3.8 + uTime * 1.4) * 0.005, 0.01, 0.99)
  );
  vec3 reflRaw = texture(uReflTex, reflUV).rgb;

  // Posterized (cel-shaded flat color block) water reflection!
  float levels = 4.5;
  vec3 reflPost = floor(reflRaw * levels + 0.45) / levels;
  // Push chroma softly toward sea-glass teal / crisp white / deep blue blocks
  float lum = dot(reflPost, vec3(0.299, 0.587, 0.114));
  vec3 deepBlock = vec3(0.14, 0.44, 0.56);
  vec3 midBlock = vec3(0.32, 0.72, 0.78);
  vec3 brightBlock = vec3(0.88, 0.97, 0.98);
  vec3 stylizedRefl = lum < 0.36 ? mix(deepBlock, reflPost, 0.42)
                    : lum < 0.68 ? mix(midBlock, reflPost, 0.55)
                    : mix(brightBlock, reflPost, 0.62);

  // Base sea-glass turquoise gradient (shallower near quay corner)
  float quayDistX = abs(p.x - (-3.4));
  float quayDistZ = abs(p.y - (-3.2));
  float nearWall = smoothstep(2.4, 0.0, min(quayDistX * step(-3.6, p.x) + step(p.x, -3.6) * 10.0, quayDistZ * step(-3.4, p.y) + step(p.y, -3.4) * 10.0));
  vec3 shallowCol = vec3(0.38, 0.80, 0.82);
  vec3 deepCol = vec3(0.20, 0.61, 0.70);
  vec3 waterCol = mix(deepCol, shallowCol, nearWall * 0.58 + smoothstep(10.0, -2.0, p.y) * 0.2);

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vec3(
    cos(p.x * 1.1 + uTime * 1.2) * 0.06 + gustBand * 0.09,
    1.0,
    sin(p.y * 1.2 + uTime * 1.4) * 0.06 + gustBand * 0.09
  ));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);

  // Blend posterized anime reflection crisply over sea-glass base
  vec3 col = mix(waterCol, stylizedRefl, clamp(0.36 + fres * 0.44, 0.26, 0.76));

  // Concentric raindrop & ambient ripples (only inside harbor diorama basin!)
  float rippleFoam = 0.0;
  float microRing = 0.0;
  if (uIsDistant < 0.5) {
    for (int i = 0; i < 6; i++) {
      vec4 rp = uRipples[i];
      if (rp.w > 0.01) {
        float d = length(p - rp.xy);
        float rad = rp.z * rp.w;
        float ring = abs(d - rad);
        rippleFoam += smoothstep(0.065, 0.012, ring) * (1.0 - rp.z) * 0.65;
      }
    }
    vec2 cell = floor(p * 0.95);
    vec2 fuv = fract(p * 0.95) - 0.5;
    float h = hash21(cell);
    float rph = fract(uTime * 0.78 + h * 4.3);
    float rd = length(fuv - (vec2(h, fract(h * 7.1)) - 0.5) * 0.45);
    microRing = smoothstep(0.036, 0.008, abs(rd - rph * 0.36)) * (1.0 - rph) * uRainStrength * 0.48;
  }

  // Crisp anime shore foam along seawall, steps, breakwater, and tetrapod cluster
  float edgeFoam = 0.0;
  float waveBreak = sin(p.x * 3.8 + p.y * 3.1 + uTime * 2.2) * 0.08;
  // North seawall z = -3.2 (x from -3.4 to 7.2)
  if (p.x > -3.55 && p.x < 7.35) {
    edgeFoam = max(edgeFoam, smoothstep(0.34 + waveBreak, 0.04, abs(p.y - (-3.2))));
  }
  // West seawall x = -3.4 (z from -3.2 to 8.2)
  if (p.y > -3.4 && p.y < 8.4) {
    edgeFoam = max(edgeFoam, smoothstep(0.34 + waveBreak, 0.04, abs(p.x - (-3.4))));
  }
  // Short breakwater inner & outer rim (x in [7.2, 9.0], z in [-3.2, 1.8])
  float bwX = max(max(7.2 - p.x, p.x - 9.0), 0.0);
  float bwZ = max(max(-3.2 - p.y, p.y - 1.8), 0.0);
  float bwD = length(vec2(bwX, bwZ));
  if (uIsDistant < 0.5) {
    edgeFoam = max(edgeFoam, smoothstep(0.62 + waveBreak * 1.6, 0.08, bwD));
  }
  // Slipway edge at (-9.6..-5.0, z=7.9..9.8)
  if (p.x > -9.7 && p.x < -4.9 && p.y > 7.4 && p.y < 9.9) {
    edgeFoam = max(edgeFoam, smoothstep(0.55, 0.08, abs(p.y - 8.15)) * 0.72);
  }
  // Subtle foam around tetrapod zone
  if (uIsDistant < 0.5) {
    float tetraD = length((p - vec2(8.6, 0.9)) * vec2(0.85, 0.48));
    edgeFoam = max(edgeFoam, smoothstep(1.85, 0.95, tetraD) * (0.45 + 0.55 * sin(uTime * 2.5 + p.y * 3.0)) * 0.78);
  }
  // Distant breakwater foam line
  if (uIsDistant > 0.5) {
    float distBw = max(max(-12.0 - p.x, p.x - 32.0), 0.0);
    float distBwZ = abs(p.y - (-22.0));
    if (distBw < 0.5) {
      edgeFoam = max(edgeFoam, smoothstep(1.2, 0.25, distBwZ) * 0.65);
    }
  }

  // Wake V-trail behind departing boat
  float wakeFoam = 0.0;
  if (uWakeBoat.z > 0.02) {
    vec2 fwd = vec2(sin(uWakeYaw), cos(uWakeYaw));
    vec2 side = vec2(fwd.y, -fwd.x);
    vec2 rel = p - uWakeBoat.xy;
    float along = -dot(rel, fwd);
    float across = abs(dot(rel, side));
    if (along > 0.5 && along < 9.0) {
      float spread = 0.42 + along * 0.26;
      float vEdge = smoothstep(0.45, 0.08, abs(across - spread)) * (1.0 - along / 9.0);
      float churn = smoothstep(0.65, 0.1, across) * (1.0 - along / 5.5) * (0.55 + 0.45 * sin(along * 5.0 - uTime * 7.0));
      wakeFoam = max(vEdge * 0.95, churn * 0.68) * uWakeBoat.z;
    }
  }

  // Subtle flat rings around moored hulls
  float hullFoam = 0.0;
  if (uIsDistant < 0.5) {
    for (int i = 0; i < 4; i++) {
      vec4 bf = uBoatFoot[i];
      if (bf.z < 0.1) continue;
      vec2 rel = p - bf.xy;
      float cy = cos(bf.w), sy = sin(bf.w);
      vec2 loc = vec2(rel.x * cy - rel.y * sy, rel.x * sy + rel.y * cy);
      float ell = length(loc / vec2(bf.z * 0.42, bf.z));
      hullFoam = max(hullFoam, smoothstep(0.18, 0.02, abs(ell - 1.04 + sin(uTime * 2.0 + float(i)) * 0.03)) * 0.55);
    }
  }

  float totalFoam = clamp(smoothstep(0.32, 0.55, edgeFoam + hullFoam) * 0.88 + rippleFoam + microRing + wakeFoam, 0.0, 1.0);
  col = mix(col, vec3(0.95, 0.99, 0.99), totalFoam);

  // Gust surface sheen band
  col += vec3(0.84, 0.97, 0.98) * smoothstep(0.25, 0.85, gustBand) * 0.14;

  // Cloud shadow damping
  vec2 cd = (p - uCloudCenter) * vec2(0.11, 0.14);
  float cloudMask = exp(-dot(cd, cd)) * uCloudStrength;
  col *= 1.0 - cloudMask * 0.16;

  // Sparkling warm-gold sun glints (粼光)
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 68.0);
  float glintGrid = sin(p.x * 9.5 + uTime * 3.1) * cos(p.y * 8.3 - uTime * 2.7);
  float glint = smoothstep(0.68, 0.84, spec * 4.5 + glintGrid * 0.55) * (1.0 - cloudMask * 0.72);
  col += vec3(1.0, 0.94, 0.72) * glint * (uIsDistant > 0.5 ? 0.35 : 0.62);

  // Crisp transparency so seabed gravel, tires, anchor & fish show clearly!
  float alpha = uIsDistant > 0.5 ? 0.90 : clamp(mix(0.46, 0.82, fres) + totalFoam * 0.36 + nearWall * 0.08, 0.44, 0.94);

  // Distance fog
  float dist = length(vWorldPos - uCamPos);
  float fogF = smoothstep(uFogStart, uFogEnd, dist);
  col = mix(col, uFogColor, clamp(fogF, 0.0, 0.94));
  if (uIsDistant > 0.5) alpha = mix(alpha, 1.0, fogF * 0.85);

  fragColor = vec4(col, alpha);
}
`;

const WATER_SIDE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uVP;
uniform float uTime;
out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec2 vUV;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (wp.y > -0.15) {
    float w = sin(wp.x * 0.92 + uTime * 1.15) * cos(wp.z * 0.78 + uTime * 0.92) * 0.035;
    wp.y += w;
  }
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  gl_Position = uVP * wp;
}
`;

const WATER_SIDE_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec2 vUV;
uniform vec3 uCamPos;
uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogStart;
uniform float uFogEnd;
out vec4 fragColor;
void main() {
  float hNorm = clamp((vWorldPos.y - (-2.4)) / 2.4, 0.0, 1.0);
  vec3 deepCol = vec3(0.11, 0.44, 0.54);
  vec3 shallowCol = vec3(0.32, 0.76, 0.79);
  vec3 col = mix(deepCol, shallowCol, hNorm);

  // Subtle internal sunlit refraction curtains
  float shafts = sin((vWorldPos.x + vWorldPos.z) * 1.9 + uTime * 1.05 + hNorm * 1.8) * 0.5 + 0.5;
  col += vec3(0.62, 0.95, 0.93) * smoothstep(0.62, 0.95, shafts) * hNorm * 0.16;

  // Bright anime meniscus rim hugging water surface
  float meniscus = smoothstep(0.91, 0.985, hNorm);
  col = mix(col, vec3(0.92, 0.99, 0.99), meniscus * 0.85);

  float alpha = mix(0.60, 0.36, hNorm) + meniscus * 0.42;
  float dist = length(vWorldPos - uCamPos);
  col = mix(col, uFogColor, smoothstep(uFogStart, uFogEnd, dist) * 0.85);
  fragColor = vec4(col, clamp(alpha, 0.32, 0.92));
}
`;

const PUDDLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUV;
uniform mat4 uModel;
uniform mat4 uVP;
out vec3 vWorldPos;
out vec2 vUV;
out vec4 vClipPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vUV = aUV;
  vClipPos = uVP * wp;
  gl_Position = vClipPos;
}
`;

const PUDDLE_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec2 vUV;
in vec4 vClipPos;
uniform sampler2D uReflTex;
uniform float uTime;
uniform float uRainStrength;
out vec4 fragColor;
void main() {
  vec2 centered = (vUV - 0.5) * 2.0;
  float angle = atan(centered.y, centered.x);
  float wobble = sin(angle * 3.0 + 0.6) * 0.12 + cos(angle * 5.0 - 0.4) * 0.06;
  float dist = length(centered) + wobble;
  if (dist > 0.96) discard;
  float edge = smoothstep(0.96, 0.72, dist);

  vec2 ndc = (vClipPos.xy / max(vClipPos.w, 1e-5)) * 0.5 + 0.5;
  float r1 = sin(dist * 18.0 - uTime * 5.2);
  vec2 ruv = vec2(clamp(ndc.x + r1 * 0.004, 0.01, 0.99), clamp(1.0 - ndc.y, 0.01, 0.99));
  vec3 refl = texture(uReflTex, ruv).rgb;
  // Slightly posterized bright puddle sky & boat reflection
  refl = floor(refl * 5.0 + 0.45) / 5.0;
  vec3 skyMix = mix(vec3(0.68, 0.87, 0.91), refl, 0.72);

  // Subtle concentric rain ring inside puddle
  float ph = fract(uTime * 0.85 + vWorldPos.x * 0.4);
  float ring = smoothstep(0.05, 0.012, abs(length(centered - vec2(0.18, -0.12)) - ph * 0.62)) * (1.0 - ph) * uRainStrength;
  vec3 col = mix(skyMix, vec3(0.98, 1.0, 1.0), ring * 0.72);
  fragColor = vec4(col, edge * 0.72);
}
`;

const SKY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
uniform vec3 uCamPos;
out vec3 vDir;
void main() {
  vDir = normalize(aPos);
  vec4 p = uVP * vec4(aPos * 120.0 + uCamPos, 1.0);
  gl_Position = p.xyww;
}
`;

const SKY_FS = `#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uRainbow;
uniform float uCloudDim;
out vec4 fragColor;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);

  // High-key pale cyan-white sunshower sky
  vec3 zenith = mix(vec3(0.66, 0.87, 0.93), vec3(0.56, 0.76, 0.85), uCloudDim);
  vec3 midSky = mix(vec3(0.84, 0.95, 0.96), vec3(0.74, 0.86, 0.89), uCloudDim);
  vec3 horizon = mix(vec3(0.95, 0.985, 0.975), vec3(0.84, 0.91, 0.92), uCloudDim);
  vec3 col = h > 0.25 ? mix(midSky, zenith, smoothstep(0.25, 0.85, h))
                      : mix(horizon, midSky, smoothstep(-0.02, 0.25, h));

  // Thin anime clouds drifting overhead
  if (d.y > 0.02) {
    vec2 cuv = d.xz / (d.y + 0.18) * 1.15 + vec2(uTime * 0.012, -uTime * 0.008);
    float n = vnoise(cuv) * 0.55 + vnoise(cuv * 2.1 + 3.4) * 0.30 + vnoise(cuv * 4.3) * 0.15;
    float cloud = smoothstep(0.46, 0.66, n) * smoothstep(0.02, 0.22, d.y);
    vec3 cCol = mix(vec3(0.97, 0.995, 0.99), vec3(0.85, 0.91, 0.94), smoothstep(0.55, 0.88, n) * 0.45);
    col = mix(col, cCol, cloud * (0.62 + uCloudDim * 0.22));
  }

  // Soft diffused warm sun halo
  vec3 sd = normalize(uSunDir);
  float sDot = max(dot(d, sd), 0.0);
  col += vec3(1.0, 0.96, 0.84) * pow(sDot, 16.0) * 0.28 * (1.0 - uCloudDim * 0.55);
  col += vec3(1.0, 0.98, 0.90) * smoothstep(0.992, 0.997, sDot) * 0.72 * (1.0 - uCloudDim * 0.5);

  // Subtle cel-shaded pale rainbow over outer sea when rain briefly thins!
  if (uRainbow > 0.01 && d.y > 0.01) {
    vec3 rbCenter = normalize(vec3(-0.30, 0.04, -0.95));
    float ang = acos(clamp(dot(d, rbCenter), -1.0, 1.0));
    float band = (ang - 0.34) / 0.095;
    if (band >= 0.0 && band <= 1.0) {
      float edgeFade = sin(band * 3.14159265) * smoothstep(0.01, 0.12, d.y);
      // Soft anime pastel bands
      vec3 rCol = band < 0.18 ? vec3(0.98, 0.76, 0.76)
                : band < 0.36 ? vec3(0.99, 0.89, 0.71)
                : band < 0.54 ? vec3(0.97, 0.98, 0.76)
                : band < 0.72 ? vec3(0.76, 0.95, 0.83)
                : band < 0.86 ? vec3(0.72, 0.88, 0.98)
                : vec3(0.84, 0.80, 0.96);
      col = mix(col, rCol, edgeFade * uRainbow * 0.38);
    }
  }

  fragColor = vec4(col, 1.0);
}
`;

const GODRAY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUV;
uniform mat4 uModel;
uniform mat4 uVP;
out vec2 vUV;
out vec3 vWorldPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vUV = aUV;
  gl_Position = uVP * wp;
}
`;

const GODRAY_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec3 vWorldPos;
uniform float uIntensity;
uniform float uTime;
uniform vec3 uColor;
out vec4 fragColor;
void main() {
  float across = sin(vUV.x * 3.14159265);
  float along = smoothstep(0.0, 0.16, vUV.y) * smoothstep(1.0, 0.12, vUV.y);
  float shimmer = 0.82 + 0.18 * sin(vUV.x * 14.0 + uTime * 1.4 - vUV.y * 5.0);
  float a = across * across * along * shimmer * uIntensity;
  fragColor = vec4(uColor * a, a);
}
`;

const FX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in float aAlpha;
uniform mat4 uVP;
out vec3 vCol;
out float vAlpha;
void main() {
  vCol = aColor;
  vAlpha = aAlpha;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const FX_FS = `#version 300 es
precision highp float;
in vec3 vCol;
in float vAlpha;
out vec4 fragColor;
void main() {
  fragColor = vec4(vCol, vAlpha);
}
`;

export function createShaderPrograms(gl) {
  return {
    shadow: linkProgram(gl, SHADOW_VS, SHADOW_FS, 'shadow'),
    cel: linkProgram(gl, CEL_VS, CEL_FS, 'cel'),
    outline: linkProgram(gl, OUTLINE_VS, OUTLINE_FS, 'outline'),
    glass: linkProgram(gl, GLASS_VS, GLASS_FS, 'glass'),
    water: linkProgram(gl, WATER_VS, WATER_FS, 'water'),
    waterSide: linkProgram(gl, WATER_SIDE_VS, WATER_SIDE_FS, 'waterSide'),
    puddle: linkProgram(gl, PUDDLE_VS, PUDDLE_FS, 'puddle'),
    sky: linkProgram(gl, SKY_VS, SKY_FS, 'sky'),
    godRay: linkProgram(gl, GODRAY_VS, GODRAY_FS, 'godRay'),
    fx: linkProgram(gl, FX_VS, FX_FS, 'fx'),
  };
}
