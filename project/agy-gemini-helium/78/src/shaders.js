// All WebGL2 GLSL 300 es shaders for Sky Citadel

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=5) in float aMat;
layout(location=6) in float aWind;

uniform mat4 uLightVP;
uniform mat4 uModel;
uniform float uTime;
uniform float uGustStrength;
uniform vec2 uGustCenter;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (aWind > 0.001) {
    float m = floor(aMat + 0.5);
    if (m == 6.0) {
      wp.x += sin(uTime * 1.45 + wp.x * 0.23 + wp.z * 0.19) * 0.14 * aWind;
      wp.z += cos(uTime * 1.18 + wp.z * 0.21) * 0.10 * aWind;
    } else if (m == 7.0) {
      float gust = uGustStrength * exp(-length(wp.xz - uGustCenter) * 0.028);
      float wave = sin(uTime * 4.2 + wp.x * 0.35 + wp.z * 0.35 - aWind * 3.8);
      wp.z += (wave * 0.26 + gust * 0.85) * aWind;
    }
  }
  gl_Position = uLightVP * wp;
}`;

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

export const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aUv;
layout(location=3) in vec3 aCol;
layout(location=4) in float aAo;
layout(location=5) in float aMat;
layout(location=6) in float aWind;

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat4 uLightVP;
uniform float uTime;
uniform float uGustStrength;
uniform vec2 uGustCenter;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec3 vCol;
out float vAo;
flat out float vMat;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float m = floor(aMat + 0.5);
  if (aWind > 0.001) {
    if (m == 6.0) {
      float gust = uGustStrength * exp(-length(wp.xz - uGustCenter) * 0.025);
      wp.x += (sin(uTime * 1.45 + wp.x * 0.21 + wp.z * 0.19) * 0.15 + gust * 0.38) * aWind;
      wp.z += cos(uTime * 1.18 + wp.z * 0.22 + wp.y * 0.08) * 0.11 * aWind;
    } else if (m == 7.0) {
      float gust = uGustStrength * exp(-length(wp.xz - uGustCenter) * 0.028);
      float wave = sin(uTime * 4.2 + wp.x * 0.31 + wp.z * 0.27 - aWind * 4.2);
      float flutter = sin(uTime * 9.5 + aWind * 7.0) * 0.06;
      wp.z += (wave * 0.24 + flutter + gust * 0.85) * aWind;
      wp.x += gust * 0.25 * aWind;
      wp.y += sin(uTime * 3.1 - aWind * 2.5) * 0.08 * aWind;
    }
  }
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNor);
  vUv = aUv;
  vCol = aCol;
  vAo = aAo;
  vMat = m;
  vShadowCoord = uLightVP * wp;
  gl_Position = uVP * wp;
}`;

export const MAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec3 vCol;
in float vAo;
flat in float vMat;
in vec4 vShadowCoord;

uniform sampler2D uShadowMap;
uniform sampler2D uTexStone;
uniform sampler2D uTexCopper;
uniform sampler2D uTexRock;
uniform sampler2D uTexWood;
uniform sampler2D uTexPlaza;
uniform sampler2D uTexRose;
uniform sampler2D uTexClock;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform vec3 uShadowTint;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform float uGlowScale;
uniform float uShadowEnabled;
uniform float uAlpha;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbmCloud(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return s;
}

float sampleShadow(vec3 N, vec3 L) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 sc = vShadowCoord.xyz / max(vShadowCoord.w, 1e-5);
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 || sc.z < 0.0) {
    return 1.0;
  }
  float bias = max(0.0018, 0.0045 * (1.0 - max(dot(N, L), 0.0)));
  vec2 texel = vec2(1.0 / 2048.0);
  float lit = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      float d = texture(uShadowMap, sc.xy + vec2(float(dx), float(dy)) * texel * 1.45).r;
      lit += (sc.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

vec3 toLin(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  int m = int(vMat + 0.5);

  vec3 albedo = toLin(vCol);
  float rough = 0.72;
  float metal = 0.0;
  vec3 emissive = vec3(0.0);
  float outAlpha = uAlpha;

  if (m == 0) {
    vec3 tex = toLin(texture(uTexStone, vUv).rgb);
    albedo *= mix(vec3(1.0), tex * 1.18, 0.78);
    // Subtle moisture/moss weathering at low underside surfaces
    float lowMoss = smoothstep(4.0, -6.0, vWorldPos.y) * smoothstep(-0.3, 0.45, -N.y) * 0.30;
    albedo = mix(albedo, toLin(vec3(0.24, 0.34, 0.22)), lowMoss);
    rough = 0.76;
  } else if (m == 1) {
    vec3 tex = toLin(texture(uTexCopper, vUv).rgb);
    albedo *= mix(vec3(1.0), tex * 1.65, 0.68);
    rough = 0.38;
    metal = 0.38;
    // Slight golden oxidation sheen on grazing edges
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    albedo += vec3(0.16, 0.12, 0.04) * fres;
  } else if (m == 2) {
    rough = 0.22;
    metal = 0.92;
  } else if (m == 3) {
    vec3 tex = toLin(texture(uTexRock, vUv).rgb);
    albedo *= mix(vec3(1.0), tex * 1.55, 0.78);
    // Wet darkening near waterfall spray zones / low tip
    float wetness = smoothstep(-28.0, -48.0, vWorldPos.y) * 0.32;
    albedo *= (1.0 - wetness);
    rough = mix(0.88, 0.40, wetness);
  } else if (m == 4) {
    vec3 tex = toLin(texture(uTexWood, vUv).rgb);
    albedo *= mix(vec3(1.0), tex * 1.45, 0.72);
    rough = 0.84;
  } else if (m == 5) {
    vec3 tex = toLin(texture(uTexCopper, vUv).rgb);
    float tile = dot(tex, vec3(0.333));
    albedo *= (0.78 + tile * 1.45);
    rough = 0.76;
  } else if (m == 6) {
    float n = vnoise(vWorldPos.xz * 0.55 + vWorldPos.y * 0.2);
    albedo *= (0.82 + 0.36 * n);
    rough = 0.82;
    float sss = pow(max(dot(-V, L), 0.0), 2.5) * 0.24;
    emissive += albedo * uSunColor * sss * 0.32;
  } else if (m == 7) {
    rough = 0.76;
    float sss = pow(max(abs(dot(N, L)), 0.0), 1.4) * 0.16;
    emissive += albedo * sss;
  } else if (m == 8) {
    // Glowing pale-blue crystal clusters
    float pulse = 0.82 + 0.18 * sin(uTime * 1.65 + vWorldPos.x * 0.3 + vWorldPos.y * 0.25);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    albedo = mix(vec3(0.16, 0.58, 0.96), vec3(0.68, 0.92, 1.0), fres * 0.7);
    rough = 0.12;
    metal = 0.12;
    emissive = vec3(0.18, 0.62, 1.25) * (0.95 + fres * 1.15) * pulse * (0.82 + uGlowScale * 0.72);
  } else if (m == 9) {
    // Cathedral spire floating crystal orb
    float swirl = fbmCloud(vUv * 4.0 + vec2(uTime * 0.18, -uTime * 0.12));
    float pulse = 0.88 + 0.12 * sin(uTime * 1.9);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.1);
    vec3 coreCol = mix(vec3(0.24, 0.76, 1.0), vec3(1.0, 0.84, 0.48), swirl * 0.58);
    albedo = coreCol;
    rough = 0.06;
    metal = 0.08;
    emissive = coreCol * (1.28 + fres * 1.35) * pulse * (0.92 + uGlowScale * 0.58);
  } else if (m == 10) {
    // Warm cathedral doorway / lantern / beacon glow
    float flicker = 0.94 + 0.06 * sin(uTime * 3.8 + vWorldPos.x * 1.7 + vWorldPos.z * 1.3);
    emissive = toLin(vCol) * flicker * (1.45 + uGlowScale * 1.35);
  } else if (m == 11) {
    rough = 0.48;
    metal = 0.74;
  } else if (m == 12) {
    rough = 0.30;
    metal = 0.85;
  } else if (m == 13) {
    vec3 tex = toLin(texture(uTexRose, vUv).rgb);
    albedo = tex;
    rough = 0.18;
    emissive = tex * (0.72 + uGlowScale * 1.15);
  } else if (m == 14) {
    vec3 tex = toLin(texture(uTexClock, vUv).rgb);
    albedo = tex;
    rough = 0.36;
    emissive = tex * max(0.0, uGlowScale - 0.85) * 0.42;
  } else if (m == 15) {
    // Airship hull canvas with stitched rib bands
    float rib = smoothstep(0.04, 0.0, abs(fract(vUv.x * 4.0) - 0.5));
    float seam = smoothstep(0.03, 0.0, abs(fract(vUv.y * 5.0) - 0.5));
    albedo = mix(albedo, albedo * vec3(0.55, 0.48, 0.36), max(rib * 0.55, seam * 0.38));
    rough = 0.82;
  } else if (m == 16) {
    vec3 tex = toLin(texture(uTexPlaza, vUv).rgb);
    albedo = tex;
    rough = 0.54;
  }

  // Soft stylized lighting + dynamic drifting cloud shadows
  float ndlRaw = dot(N, L);
  float wrap = smoothstep(-0.18, 0.88, ndlRaw);
  float shadow = sampleShadow(N, L);

  // Traveling cloud shadow bands gliding softly across the sky citadel
  float cShadowNoise = fbmCloud(vWorldPos.xz * 0.0085 + vec2(uTime * 0.011, uTime * 0.006));
  float cloudMask = smoothstep(0.36, 0.68, cShadowNoise);
  float cloudLight = mix(0.60, 1.0, cloudMask);

  float sunFactor = wrap * shadow * cloudLight;

  // Hemisphere sky / warm cloud bounce ambient (converted to linear)
  vec3 hemiSkyL = toLin(uHemiSky);
  vec3 hemiGndL = toLin(uHemiGround);
  vec3 shTintL = toLin(uShadowTint);
  vec3 fogL = toLin(uFogColor);

  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(hemiGndL, hemiSkyL, hemi) * vAo * 0.88;
  float bounce = smoothstep(0.1, -0.9, N.y) * smoothstep(20.0, -45.0, vWorldPos.y) * 0.24;
  ambient += hemiGndL * bounce;

  // Warm sun vs cool blue-violet shadow separation
  vec3 diffuse = albedo * (mix(shTintL * vAo * 0.9, ambient, 0.62) + uSunColor * sunFactor * 0.95);
  // Subtle silhouette rim light
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.4) * smoothstep(-0.3, 0.8, ndlRaw + 0.25);
  vec3 rimCol = uSunColor * rim * mix(0.14, 0.36, metal) * cloudLight;

  // Stylized Blinn-Phong micro-specular
  vec3 H = normalize(L + V);
  float specPow = mix(14.0, 96.0, 1.0 - rough);
  float spec = pow(max(dot(N, H), 0.0), specPow) * (0.04 + metal * 0.92 + (1.0 - rough) * 0.26);
  vec3 specTint = mix(vec3(1.0), albedo, metal);
  vec3 specCol = specTint * uSunColor * spec * sunFactor;

  vec3 color = diffuse + specCol + rimCol + emissive;

  // Subtle cathedral interior doorway warm spill bounce near (0,18,7.6)
  float dDoor = length(vWorldPos - vec3(0.0, 18.2, 7.6));
  if (dDoor < 14.0 && m != 10) {
    float doorFall = exp(-dDoor * 0.24) * (0.34 + uGlowScale * 0.28);
    color += albedo * vec3(1.0, 0.60, 0.22) * doorFall;
  }

  // Distance + subtle low-altitude cloud mist fog (keeps citadel & mobile view crisp!)
  float dist = length(vWorldPos - uCamPos);
  float fogAmt = 1.0 - exp(-pow(max(0.0, dist - 72.0) * uFogDensity, 1.28));
  float heightMist = exp(-max(0.0, vWorldPos.y + 44.0) * 0.065) * 0.28;
  fogAmt = clamp(fogAmt + heightMist * smoothstep(55.0, 220.0, dist), 0.0, 0.82);
  color = mix(color, fogL, fogAmt);

  fragColor = vec4(color, outAlpha);
}`;

// Sky Dome with sun halo, wispy cirrus clouds, and twinkling night stars
export const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
out vec3 vDir;
void main() {
  vDir = aPos;
  vec4 p = uVP * vec4(aPos, 1.0);
  gl_Position = p.xyww;
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSunGlow;
uniform float uTime;
uniform float uStarAlpha;
out vec4 fragColor;

float h21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * n2(p);
    p *= 2.04;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.25, 1.0);
  vec3 topL = pow(max(uSkyTop, vec3(0.0)), vec3(2.2));
  vec3 midL = pow(max(uSkyMid, vec3(0.0)), vec3(2.2));
  vec3 horL = pow(max(uSkyHorizon, vec3(0.0)), vec3(2.2));
  vec3 glowL = pow(max(uSunGlow, vec3(0.0)), vec3(2.2));

  vec3 sky = mix(horL, midL, smoothstep(-0.04, 0.22, h));
  sky = mix(sky, topL, smoothstep(0.18, 0.78, h));

  vec3 sDir = normalize(uSunDir);
  float sunCos = max(dot(d, sDir), 0.0);
  sky += glowL * pow(sunCos, 6.0) * 0.48;
  sky += glowL * pow(sunCos, 56.0) * 0.85;
  float disc = smoothstep(0.9984, 0.9994, sunCos);
  sky += glowL * disc * 3.4;

  // High wispy cirrus clouds catching sun tint
  if (d.y > 0.02) {
    vec2 cuv = d.xz / (d.y + 0.16) * 0.72 + vec2(uTime * 0.0055, uTime * 0.0022);
    float c = smoothstep(0.46, 0.80, fbm(cuv * vec2(1.4, 0.75)));
    c *= smoothstep(0.02, 0.16, d.y) * smoothstep(0.98, 0.35, d.y);
    vec3 cCol = mix(horL * 1.12, glowL * 1.4, pow(sunCos, 3.0) * 0.65 + 0.15);
    sky = mix(sky, cCol, c * (uStarAlpha > 0.5 ? 0.12 : 0.45));
  }

  // Stars for dusk / starlit sanctuary night
  if (uStarAlpha > 0.01 && d.y > 0.0) {
    vec2 suv = floor((d.xz / (d.y + 0.35)) * 210.0);
    float star = h21(suv);
    float tw = 0.72 + 0.28 * sin(uTime * 2.2 + star * 90.0);
    float sMask = smoothstep(0.9942, 0.999, star) * smoothstep(0.0, 0.22, d.y);
    sky += vec3(0.76, 0.88, 1.0) * sMask * tw * uStarAlpha * 1.8;
  }

  sky = mix(horL * 0.92, sky, smoothstep(-0.22, 0.02, d.y));
  fragColor = vec4(sky, 1.0);
}`;

// Billowing animated sea-of-clouds mesh
export const CLOUD_SEA_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=2) in vec2 aUv;

uniform mat4 uVP;
uniform float uTime;

out vec3 vWorldPos;
out float vHeight;
out vec2 vUv;

float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
             mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 p = aPos;
  vec2 q = p.xz * 0.011 + vec2(uTime * 0.018, uTime * 0.008);
  float w1 = n2(q);
  float w2 = n2(q * 2.2 - vec2(uTime * 0.012, -uTime * 0.010));
  float ridge = w1 * 0.65 + w2 * 0.35;
  float dCenter = length(p.xz);
  float bowl = smoothstep(14.0, 78.0, dCenter);
  float disp = (ridge - 0.38) * 16.0 + bowl * 8.0 - (1.0 - bowl) * 8.5;
  p.y += disp;
  vWorldPos = p;
  vHeight = ridge;
  vUv = aUv;
  gl_Position = uVP * vec4(p, 1.0);
}`;

export const CLOUD_SEA_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in float vHeight;
in vec2 vUv;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;

out vec4 fragColor;

float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
             mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec2 q = vWorldPos.xz * 0.022 + vec2(uTime * 0.024, uTime * 0.010);
  float billow = n2(q) * 0.55 + n2(q * 2.35 + 1.7) * 0.30 + n2(q * 4.8 - 2.3) * 0.15;
  float dx = n2(q + vec2(0.08, 0.0)) - n2(q - vec2(0.08, 0.0));
  float dz = n2(q + vec2(0.0, 0.08)) - n2(q - vec2(0.0, 0.08));
  vec3 N = normalize(vec3(-dx * 2.6, 1.0, -dz * 2.6));
  vec3 L = normalize(uSunDir);
  float lit = smoothstep(-0.30, 0.85, dot(N, L)) * 0.62 + billow * 0.48;
  vec3 cLitL = pow(max(uCloudLit, vec3(0.0)), vec3(2.2));
  vec3 cShdL = pow(max(uCloudShade, vec3(0.0)), vec3(2.2));
  vec3 fogL = pow(max(uFogColor, vec3(0.0)), vec3(2.2));
  vec3 col = mix(cShdL, cLitL, clamp(lit, 0.0, 1.0));
  // Subtle crystal pale-blue bounce right under the main spire crystal cluster!
  float crystalBounce = exp(-length(vWorldPos.xz) * 0.072) * 0.42;
  col += vec3(0.16, 0.58, 1.0) * crystalBounce;

  float dist = length(vWorldPos - uCamPos);
  float fog = 1.0 - exp(-pow(max(0.0, dist - 80.0) * uFogDensity * 1.45, 1.25));
  col = mix(col, fogL, clamp(fog, 0.0, 0.94));
  fragColor = vec4(col, 1.0);
}`;

// Instanced billboard soft cloud puffs & waterfall mist sprites
export const PUFF_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
// per-instance:
layout(location=1) in vec4 aPosScale;  // xyz = pos, w = size
layout(location=2) in vec4 aParams;    // x = phase, y = driftSpeed, z = alpha, w = tintType (0=cloud, 1=mist, 2=smoke)

uniform mat4 uVP;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTime;

out vec2 vUv;
out float vAlpha;
out float vType;
out float vLitHeight;

void main() {
  vec3 base = aPosScale.xyz;
  float sz = aPosScale.w;
  float ph = aParams.x;
  float spd = aParams.y;
  float t = aParams.w;

  if (t < 0.5) {
    base.x += sin(uTime * 0.14 * spd + ph) * 3.8;
    base.z += cos(uTime * 0.11 * spd + ph * 1.3) * 3.2;
    base.y += sin(uTime * 0.22 + ph) * 0.9;
  } else if (t < 1.5) {
    float cyc = fract(uTime * 0.38 * spd + ph);
    base.y += cyc * 4.5;
    base.x += sin(cyc * 6.28 + ph) * 1.4;
    sz *= (0.75 + cyc * 0.85);
  } else {
    float cyc = fract(uTime * 0.28 * spd + ph);
    base.y += cyc * 7.5;
    base.x += cyc * 2.2 + sin(uTime * 1.5 + ph) * 0.45;
    sz *= (0.45 + cyc * 1.35);
  }

  vec3 wp = base + (uCamRight * aCorner.x + uCamUp * aCorner.y) * sz;
  vUv = aCorner * 0.5 + 0.5;
  vAlpha = aParams.z * (t > 0.5 ? sin(fract(uTime * (t < 1.5 ? 0.38 : 0.28) * spd + ph) * 3.14159) : 1.0);
  vType = t;
  vLitHeight = clamp((aCorner.y + 0.65) * 0.72, 0.0, 1.0);
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const PUFF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in float vAlpha;
in float vType;
in float vLitHeight;

uniform sampler2D uTexPuff;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;

out vec4 fragColor;
void main() {
  float m = texture(uTexPuff, vUv).a;
  float a = m * vAlpha;
  if (a < 0.01) discard;
  vec3 cLitL = pow(max(uCloudLit, vec3(0.0)), vec3(2.2));
  vec3 cShdL = pow(max(uCloudShade, vec3(0.0)), vec3(2.2));
  vec3 col;
  if (vType < 0.5) {
    col = mix(cShdL, cLitL, vLitHeight);
  } else if (vType < 1.5) {
    col = mix(cShdL * vec3(0.88, 0.96, 1.08), cLitL * vec3(0.92, 0.98, 1.04), vLitHeight);
  } else {
    col = mix(vec3(0.14, 0.14, 0.18), vec3(0.42, 0.40, 0.38), vLitHeight);
  }
  fragColor = vec4(col, a);
}`;

// Animated water (cistern, aqueduct, reservoir, pools, canal) & waterfalls
export const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aUv;
layout(location=3) in float aFlowType; // 0=horizontal water, 1=falling waterfall, 2=rainbow

uniform mat4 uVP;
out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vType;

void main() {
  vWorldPos = aPos;
  vNormal = aNor;
  vUv = aUv;
  vType = aFlowType;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vType;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyHorizon;
uniform float uTime;
uniform float uGlowScale;

out vec4 fragColor;

float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.31);
  return fract(p.x * p.y);
}
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
             mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  if (vType > 1.5) {
    // Soft translucent sunlit rainbow arc in waterfall mist
    float s = vUv.y;
    vec3 rb = 0.5 + 0.5 * cos(6.28318 * (s * 0.78 + vec3(0.0, 0.33, 0.67)));
    float archFade = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
    float edgeFade = sin(clamp(s, 0.0, 1.0) * 3.14159);
    float vis = (uGlowScale < 1.8) ? 0.24 : 0.04;
    fragColor = vec4(mix(rb, vec3(1.0), 0.22), archFade * edgeFade * vis);
    return;
  }

  if (vType > 0.5) {
    // Cascading waterfall ribbon
    vec2 uv1 = vec2(vUv.x * 3.2, vUv.y * 2.2 - uTime * 1.45);
    vec2 uv2 = vec2(vUv.x * 6.0 + 1.3, vUv.y * 3.6 - uTime * 2.15);
    float streak = n2(uv1) * 0.6 + n2(uv2) * 0.4;
    float foam = smoothstep(0.42, 0.80, streak);
    float lip = smoothstep(0.14, 0.0, vUv.y) * 0.85;
    float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float botFade = smoothstep(1.0, 0.74, vUv.y);
    vec3 col = mix(vec3(0.32, 0.72, 0.86), vec3(0.92, 0.98, 1.0), clamp(foam * 0.85 + lip, 0.0, 1.0));
    col *= (0.72 + uSunColor * 0.32);
    float alpha = (0.58 + foam * 0.32 + lip * 0.22) * edge * botFade;
    fragColor = vec4(col, clamp(alpha, 0.0, 0.92));
    return;
  }

  // Flowing turquoise canal / aqueduct / reservoir water
  vec2 wuv = vUv * 2.2 + vec2(0.0, -uTime * 0.58);
  float r1 = n2(wuv);
  float r2 = n2(wuv * 2.1 + vec2(uTime * 0.22, -uTime * 0.78));
  float wave = r1 * 0.6 + r2 * 0.4;
  vec3 N = normalize(vNormal + vec3((r1 - 0.5) * 0.18, 0.0, (r2 - 0.5) * 0.18));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 baseWater = mix(vec3(0.03, 0.24, 0.38), vec3(0.09, 0.50, 0.66), wave);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 56.0) * 1.1;
  float foamEdge = smoothstep(0.09, 0.0, min(vUv.x, 1.0 - vUv.x)) * 0.42;
  vec3 horL = pow(max(uSkyHorizon, vec3(0.0)), vec3(2.2));
  vec3 col = mix(baseWater, horL * 0.92, fres * 0.52) + uSunColor * spec * 0.72 + vec3(0.76, 0.92, 1.0) * (foamEdge + smoothstep(0.76, 0.92, wave) * 0.28);
  fragColor = vec4(col, 0.88);
}`;

// Additive volumetric god rays & lighthouse sweeping light beam
export const RAY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in float aIntensity;
uniform mat4 uVP;
uniform mat4 uModel;
out vec2 vUv;
out float vInt;
void main() {
  vUv = aUv;
  vInt = aIntensity;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}`;

export const RAY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in float vInt;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  float side = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
  side = side * side;
  float len = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
  float a = side * len * vInt * uAlpha;
  fragColor = vec4(uColor * a, a);
}`;

// Post-processing fullscreen triangle shaders
export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = clamp((lum - uThreshold) / max(0.35, lum), 0.0, 1.0);
  fragColor = vec4(c * soft, 1.0);
}`;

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
  sum += texture(uTex, vUv + uDir * 3.2308).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.2308).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uExposure;
uniform float uBloomStrength;
out vec4 fragColor;

vec3 acesFilm(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 scene = texture(uScene, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb * uBloomStrength;
  vec3 col = (scene + bloom) * uExposure;
  col = acesFilm(col);
  // Subtle warm cinema vignette
  vec2 d = vUv - 0.5;
  float vig = 1.0 - dot(d, d) * 0.34;
  col *= clamp(vig, 0.72, 1.0);
  // Linear -> sRGB gamma
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}`;
