// Pure GLSL 300 es anime NPR / cel-shaded shader suite.

export function createProgram(gl, vsSrc, fsSrc, label = 'shader') {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc, label + ':VS');
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc, label + ':FS');
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    throw new Error(`Link error in ${label}: ${info}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function compile(gl, type, src, label) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    throw new Error(`Compile error in ${label}: ${info}`);
  }
  return s;
}

// ---------------------------------------------------------------------------
// 1. Shadow depth pass
// ---------------------------------------------------------------------------
export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}`;

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

// Instanced foliage shadow pass
export const FOLIAGE_SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUV;
layout(location = 4) in vec4 iPosScale;
layout(location = 5) in vec4 iRotCol;
uniform mat4 uLightVP;
uniform float uTime;
uniform float uGust;
out vec2 vUV;
void main() {
  vUV = aUV;
  float sway = sin(uTime * 1.45 + iPosScale.x * 0.7 + iPosScale.z * 0.5) * (0.045 + uGust * 0.14);
  float c = cos(iRotCol.x), s = sin(iRotCol.x);
  vec3 p = aPos * iPosScale.w;
  p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  p.x += sway * (aPos.y + 0.45);
  gl_Position = uLightVP * vec4(p + iPosScale.xyz, 1.0);
}`;

export const FOLIAGE_SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
void main() {
  if (texture(uTex, vUV).a < 0.42) discard;
}`;

// ---------------------------------------------------------------------------
// 2. Main anime cel-shaded surface shader
// ---------------------------------------------------------------------------
export const CEL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec3 aCol;
layout(location = 4) in vec4 aParams; // x=outline, y=spec, z=emissive, w=sss

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUV;
out vec3 vCol;
out vec4 vParams;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  vCol = aCol;
  vParams = aParams;
  vShadowCoord = uLightVP * wp;
  gl_Position = uVP * wp;
}`;

export const CEL_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUV;
in vec3 vCol;
in vec4 vParams;
in vec4 vShadowCoord;

uniform sampler2D uTex;
uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uShadowColor;
uniform vec3 uRimColor;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uCloudOffset;
uniform float uCloudAmount;
uniform float uGlobeGlow;
uniform vec3 uGlobePos;
uniform float uGlobePulse;
uniform float uLanternBoost;
uniform float uNightFactor;

// Up to 6 warm lantern positions
uniform vec3 uLanterns[6];

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float calcShadow(vec4 sc, float ndl) {
  vec3 proj = sc.xyz / sc.w * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = max(0.0022, 0.0065 * (1.0 - max(ndl, 0.0)));
  vec2 texel = vec2(1.0 / 2048.0);
  float lit = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      float d = texture(uShadowMap, proj.xy + vec2(x, y) * texel * 1.4).r;
      lit += (proj.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

void main() {
  vec4 texCol = texture(uTex, vUV);
  vec3 base = texCol.rgb * vCol;
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Drifting cloud shadow sweeping slowly across the diorama
  float cloudCoord = vWorldPos.x * 0.12 - vWorldPos.z * 0.07 + uCloudOffset;
  float cloudWave = sin(cloudCoord) * 0.5 + 0.5;
  float cloudMask = smoothstep(0.62, 0.90, cloudWave) * uCloudAmount;

  float ndl = dot(N, L);
  float shadow = calcShadow(vShadowCoord, ndl);
  float lightRaw = ndl * 0.5 + 0.5;
  float combined = min(mix(0.28, lightRaw, 0.35 + 0.65 * shadow), 1.0 - cloudMask * 0.52);

  // Anime studio interior is softly dimmer than sunlit courtyard so globe shines!
  float inStudio = (
    smoothstep(-8.2, -7.8, vWorldPos.x) * (1.0 - smoothstep(-2.2, -1.7, vWorldPos.x)) *
    smoothstep(-7.1, -6.7, vWorldPos.z) * (1.0 - smoothstep(-0.9, -0.4, vWorldPos.z)) *
    smoothstep(0.75, 1.05, vWorldPos.y) * (1.0 - smoothstep(3.6, 4.1, vWorldPos.y))
  );
  combined *= (1.0 - inStudio * 0.24);

  // 3-band crisp cel ramp with soft hand-painted anime terminator
  float band1 = smoothstep(0.38, 0.45, combined);
  float band2 = smoothstep(0.70, 0.77, combined);
  vec3 toonLit = mix(uShadowColor, mix(uShadowColor * 0.45 + uSunColor * 0.58, uSunColor, band2), band1);

  vec3 color = base * toonLit;

  // Cel specular highlight (lacquer, brass, kawara tile glaze, engawa sheen)
  if (vParams.y > 0.02) {
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(18.0, 56.0, vParams.y));
    float celSpec = smoothstep(0.55, 0.63, spec) * shadow * (1.0 - cloudMask * 0.6);
    color += uSunColor * celSpec * vParams.y * 0.48;
  }

  // Warm backlit rim light (anime autumn golden edge)
  float fres = 1.0 - max(dot(N, V), 0.0);
  float rimBack = smoothstep(-0.4, 0.7, dot(-V, L));
  float rim = smoothstep(0.62, 0.78, fres) * (0.35 + 0.65 * rimBack) * (1.0 - cloudMask * 0.65);
  color += uRimColor * rim * (0.32 - 0.16 * uNightFactor);

  // Subsurface warm orange-red translucency (petals/leaves)
  if (vParams.w > 0.01) {
    float sss = pow(max(dot(V, -L), 0.0), 2.5) * vParams.w * (1.0 - cloudMask * 0.6);
    color += base * vec3(1.4, 0.55, 0.18) * sss * 0.55;
  }

  // Subtle pool water caustics onto tart rim, underside of engawa & studio ceiling!
  float dPond = length(vWorldPos.xz - vec2(-0.2, 6.2));
  float causticZone = (1.0 - smoothstep(2.4, 3.8, dPond)) * step(-0.5, vWorldPos.y) * (1.0 - step(0.65, vWorldPos.y));
  float ceilCaustic = inStudio * step(2.6, vWorldPos.y) * smoothstep(-0.1, -0.8, N.y);
  float cAmt = max(causticZone * 0.8, ceilCaustic * 0.65) * (1.0 - cloudMask * 0.55) * (1.0 - uNightFactor * 0.7);
  if (cAmt > 0.01) {
    float cw = sin(vWorldPos.x * 4.5 + uTime * 1.9) * cos(vWorldPos.z * 4.1 - uTime * 1.5);
    float cBand = smoothstep(0.45, 0.62, cw * 0.5 + 0.5);
    color += vec3(0.45, 0.82, 0.98) * cBand * cAmt * 0.24;
  }

  // Stargazing globe cool-blue & pale-gold local light + rotating constellation specks!
  vec3 toGlobe = uGlobePos - vWorldPos;
  float gDist = length(toGlobe);
  if (gDist < 4.8) {
    float att = pow(1.0 - clamp(gDist / 4.8, 0.0, 1.0), 1.8);
    float gBoost = uGlobeGlow * (1.0 + cloudMask * 0.65 + uNightFactor * 0.9 + uGlobePulse * 0.85);
    vec3 gTint = mix(vec3(0.32, 0.72, 1.0), vec3(1.0, 0.84, 0.45), 0.25 + 0.35 * sin(uTime * 0.8 + gDist));
    color += base * gTint * att * gBoost * 0.62;
    // Projected constellation star specks onto studio walls, ceiling & tatami!
    if (inStudio > 0.1 && gDist > 0.75) {
      vec3 dir = normalize(-toGlobe);
      float ang = uTime * 0.14;
      mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
      vec2 proj = rot * vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 5.2;
      vec2 cell = floor(proj);
      vec2 f = fract(proj) - 0.5;
      float h = hash21(cell);
      if (h > 0.79) {
        float star = smoothstep(0.18, 0.04, length(f + (vec2(hash21(cell + 3.1), hash21(cell + 7.4)) - 0.5) * 0.55));
        float speckVis = (0.35 + cloudMask * 0.65 + uNightFactor * 0.9 + uGlobePulse * 0.55) * att;
        color += mix(vec3(0.62, 0.88, 1.0), vec3(1.0, 0.9, 0.62), fract(h * 13.0)) * star * speckVis * 0.78;
      }
    }
  }

  // Lantern warm local glow pools (subtle in afternoon, rich in cloud/dusk/night)
  float lStrength = uLanternBoost * (0.28 + cloudMask * 0.52 + uNightFactor * 0.95);
  vec3 lanternSum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float ld = length(uLanterns[i] - vWorldPos);
    float la = max(0.0, 1.0 - ld / 3.4);
    lanternSum += vec3(1.0, 0.68, 0.30) * (la * la);
  }
  color += base * lanternSum * lStrength * 0.58;

  // Emissive surfaces (lantern paper, star globe core, shrine mirror glint, desk lamp)
  if (vParams.z > 0.01) {
    float eBoost = vParams.z * (1.0 + uNightFactor * 0.55 + cloudMask * 0.25);
    color = mix(color, base * (1.15 + eBoost * 0.6), clamp(eBoost, 0.0, 1.0));
  }

  // Gentle rear forest mist & distant horizon haze (keeps front crisp!)
  float rearMist = smoothstep(-3.0, -9.2, vWorldPos.z) * smoothstep(0.2, 6.2, vWorldPos.y) * 0.24;
  float dist = length(uCamPos - vWorldPos);
  float distFog = smoothstep(26.0, 56.0, dist) * 0.38;
  color = mix(color, uFogColor, clamp(rearMist + distFog, 0.0, 0.55));

  fragColor = vec4(color, texCol.a);
}`;

// ---------------------------------------------------------------------------
// 3. Inverted-hull thin sepia-ink anime outline shader
// ---------------------------------------------------------------------------
export const OUTLINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 4) in vec4 aParams;

uniform mat4 uVP;
uniform mat4 uModel;
uniform vec3 uCamPos;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vec3 wn = normalize(mat3(uModel) * aNorm);
  float dist = length(uCamPos - wp.xyz);
  float width = aParams.x * clamp(dist * 0.055, 0.55, 1.45);
  wp.xyz += wn * width;
  gl_Position = uVP * wp;
}`;

export const OUTLINE_FS = `#version 300 es
precision highp float;
uniform vec3 uInkColor;
out vec4 fragColor;
void main() {
  fragColor = vec4(uInkColor, 1.0);
}`;

// ---------------------------------------------------------------------------
// 4. Instanced stylized foliage cluster shader
// ---------------------------------------------------------------------------
export const FOLIAGE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;
layout(location = 4) in vec4 iPosScale; // xyz = world pos, w = scale
layout(location = 5) in vec4 iRotCol;   // x = rotY, yzw = RGB tint

uniform mat4 uVP;
uniform mat4 uLightVP;
uniform float uTime;
uniform float uGust;

out vec2 vUV;
out vec3 vTint;
out vec3 vWorldPos;
out vec3 vNorm;
out vec4 vShadowCoord;

void main() {
  float wave = sin(uTime * 1.45 + iPosScale.x * 0.72 + iPosScale.z * 0.52);
  float gustWave = smoothstep(7.5, -7.5, iPosScale.x - uGust * 14.0 + 3.0) * sin(uTime * 5.2 + iPosScale.z) * 0.16;
  float sway = (wave * 0.048 + gustWave * uGust) * (aPos.y + 0.52);

  float c = cos(iRotCol.x), s = sin(iRotCol.x);
  vec3 p = aPos * iPosScale.w;
  p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  p.x += sway;
  p.z += sway * 0.45;
  vec3 wp = p + iPosScale.xyz;

  vec3 n = aNorm;
  n = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c);

  vUV = aUV;
  vTint = iRotCol.yzw;
  vWorldPos = wp;
  vNorm = normalize(n);
  vShadowCoord = uLightVP * vec4(wp, 1.0);
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const FOLIAGE_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec3 vTint;
in vec3 vWorldPos;
in vec3 vNorm;
in vec4 vShadowCoord;

uniform sampler2D uTex;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uShadowColor;
uniform vec3 uFogColor;
uniform float uCloudOffset;
uniform float uCloudAmount;
uniform float uNightFactor;

out vec4 fragColor;

void main() {
  vec4 t = texture(uTex, vUV);
  if (t.a < 0.42) discard;

  vec3 base = t.rgb * vTint;
  vec3 N = normalize(vNorm);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  float cloudMask = smoothstep(0.62, 0.90, sin(vWorldPos.x * 0.12 - vWorldPos.z * 0.07 + uCloudOffset) * 0.5 + 0.5) * uCloudAmount;
  float ndl = dot(N, L) * 0.5 + 0.5;
  float lit = ndl * (1.0 - cloudMask * 0.45);

  float b1 = smoothstep(0.32, 0.44, lit);
  float b2 = smoothstep(0.68, 0.78, lit);
  vec3 toon = mix(uShadowColor * 1.04, mix(uShadowColor * 0.35 + uSunColor * 0.68, uSunColor * 1.08, b2), b1);

  vec3 col = base * toon;
  // Subsurface bright backlit glow for maple & ginkgo canopies!
  float sss = pow(max(dot(V, -L), 0.0), 2.2) * (1.0 - cloudMask * 0.65) * (1.0 - uNightFactor * 0.85);
  col += base * vec3(1.45, 0.68, 0.22) * sss * 0.48;

  // Soft rear forest mist
  float mist = smoothstep(-3.0, -9.2, vWorldPos.z) * 0.26;
  col = mix(col, uFogColor, mist);
  fragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------
// 5. Sky dome gradient + wispy cirrus clouds + sun/moon + stars
// ---------------------------------------------------------------------------
export const SKY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vClip;
void main() {
  vClip = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vClip;
uniform mat4 uInvVP;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uMidSky;
uniform vec3 uHorizon;
uniform float uTime;
uniform float uNightFactor;
uniform float uDuskFactor;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
    mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 pFar = uInvVP * vec4(vClip, 1.0, 1.0);
  vec4 pNear = uInvVP * vec4(vClip, -1.0, 1.0);
  vec3 dir = normalize(pFar.xyz / pFar.w - pNear.xyz / pNear.w);

  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uMidSky, smoothstep(0.45, 0.64, h));
  col = mix(col, uZenith, smoothstep(0.60, 0.96, h));

  // Below horizon subtle warm paper/mist bounce
  if (dir.y < 0.0) {
    col = mix(uHorizon, uMidSky * 0.9, smoothstep(0.0, -0.5, dir.y));
  }

  // Wispy cirrus autumn clouds (high altitude)
  if (dir.y > 0.02) {
    vec2 cuv = dir.xz / (dir.y + 0.16) * 0.85 + vec2(uTime * 0.008, -uTime * 0.004);
    float c1 = fbm(cuv * vec2(1.4, 2.8));
    float c2 = fbm(cuv * 3.1 + vec2(c1 * 1.4, 2.0));
    float cloud = smoothstep(0.56, 0.78, c2) * smoothstep(0.02, 0.25, dir.y);
    vec3 cCol = mix(vec3(0.99, 0.96, 0.90), vec3(1.0, 0.76, 0.60), uDuskFactor);
    cCol = mix(cCol, vec3(0.24, 0.30, 0.48), uNightFactor);
    col = mix(col, cCol, cloud * (0.62 - 0.35 * uNightFactor));
  }

  // Sun / Moon disc with soft anime halo
  vec3 sDir = normalize(uSunDir);
  float sDot = dot(dir, sDir);
  vec3 sunTint = mix(vec3(1.0, 0.94, 0.78), vec3(1.0, 0.64, 0.36), uDuskFactor);
  sunTint = mix(sunTint, vec3(0.92, 0.95, 1.0), uNightFactor);
  float disc = smoothstep(0.9962, 0.9978, sDot);
  float halo = pow(max(sDot, 0.0), mix(10.0, 24.0, uNightFactor)) * (0.42 - 0.2 * uNightFactor);
  col += sunTint * (halo + disc * 1.25);

  // Night / dusk starfield
  float starVis = clamp(uNightFactor * 1.15 + uDuskFactor * 0.22, 0.0, 1.0) * smoothstep(0.02, 0.32, dir.y);
  if (starVis > 0.01) {
    vec2 suv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 46.0;
    vec2 cell = floor(suv);
    vec2 f = fract(suv) - 0.5;
    float r = hash21(cell);
    if (r > 0.91) {
      float tw = 0.7 + 0.3 * sin(uTime * 2.5 + r * 80.0);
      float st = smoothstep(0.24, 0.04, length(f + (vec2(hash21(cell + 1.2), hash21(cell + 4.9)) - 0.5) * 0.5));
      col += mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.90, 0.68), fract(r * 17.0)) * st * tw * starVis;
    }
  }

  fragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------
// 6. Crystal jelly-blue dessert pond water & glass shader (cel reflections)
// ---------------------------------------------------------------------------
export const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec3 aCol;

uniform mat4 uVP;
uniform mat4 uModel;
uniform float uTime;
uniform float uGust;
uniform int uIsWave;

out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUV;
out vec3 vCol;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  if (uIsWave == 1) {
    float ripple = sin(wp.x * 2.6 + uTime * 2.0) * cos(wp.z * 2.4 - uTime * 1.7) * (0.018 + uGust * 0.025);
    wp.y += ripple;
  }
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUV = aUV;
  vCol = aCol;
  gl_Position = uVP * wp;
}`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUV;
in vec3 vCol;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSkyTint;
uniform float uTime;
uniform float uAlpha;
uniform float uMode; // 0 = water, 1 = window glass, 2 = waterfall
uniform float uNightFactor;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);

  if (uMode > 1.5) {
    // Stylized anime waterfall ribbon
    float band = sin((vUV.y * 10.0 - uTime * 4.2) + sin(vUV.x * 12.0) * 0.4);
    float foam = smoothstep(0.35, 0.72, band);
    vec3 col = mix(vec3(0.36, 0.74, 0.90), vec3(0.92, 0.98, 1.0), foam * 0.85);
    col *= mix(1.0, 0.55, uNightFactor);
    fragColor = vec4(col, 0.72 + foam * 0.22);
    return;
  }

  if (uMode > 0.5) {
    // Studio lattice glass: translucent with subtle floral/courtyard anime reflection strip!
    float fres = 1.0 - abs(dot(N, V));
    float streak = smoothstep(0.58, 0.65, sin(vWorldPos.x * 3.0 + vWorldPos.y * 2.2 - 0.5));
    // Warm floral blush reflection hint behind flower stall
    float flowerRefl = smoothstep(-5.8, -3.5, vWorldPos.x) * (1.0 - smoothstep(-2.4, -1.8, vWorldPos.x)) * (1.0 - smoothstep(1.3, 1.8, vWorldPos.y));
    vec3 refCol = mix(uSkyTint, vec3(0.98, 0.58, 0.44), flowerRefl * 0.55);
    vec3 col = mix(vCol, refCol, 0.45 + streak * 0.35);
    fragColor = vec4(col, clamp(uAlpha + fres * 0.22 + streak * 0.14, 0.15, 0.62));
    return;
  }

  // Water surface & cross-section cutaway jelly wall
  float isTop = step(0.45, abs(N.y));
  vec3 shallow = mix(vec3(0.18, 0.72, 0.90), vec3(0.10, 0.34, 0.62), uNightFactor);
  vec3 deep = mix(vec3(0.08, 0.44, 0.74), vec3(0.04, 0.16, 0.40), uNightFactor);
  float depthMix = clamp((vWorldPos.y + 1.15) / 1.15, 0.0, 1.0);
  vec3 base = mix(deep, shallow, depthMix);

  // Stylized flat-shaded anime wave bands
  float waveA = sin(vWorldPos.x * 4.4 + uTime * 1.9 + cos(vWorldPos.z * 3.2 - uTime * 1.3));
  float waveB = cos(vWorldPos.z * 5.2 - uTime * 2.1 + vWorldPos.x * 2.0);
  float sparkle = smoothstep(0.68, 0.78, (waveA * 0.55 + waveB * 0.45));

  // Crisp cel sky & torii reflection blocks (subtle so blue jelly stays vivid!)
  float reflBlock = smoothstep(0.56, 0.62, sin(vWorldPos.x * 2.1 + vWorldPos.z * 1.3 + uTime * 0.65));
  float toriiRefl = smoothstep(1.2, 0.1, length(vWorldPos.xz - vec2(1.4, 5.8))) * isTop;

  vec3 col = mix(base, uSkyTint * 1.02, reflBlock * 0.16 * isTop);
  col = mix(col, vec3(0.95, 0.42, 0.30), toriiRefl * 0.14);
  col += vec3(0.92, 0.99, 1.0) * sparkle * (0.42 - 0.22 * uNightFactor) * isTop;

  // Glossy crisp solar glint on jelly surface
  vec3 H = normalize(L + V);
  float spec = smoothstep(0.90, 0.95, max(dot(N, H), 0.0)) * isTop;
  col += vec3(1.0, 0.98, 0.90) * spec * 0.62;

  // Cutaway glass front face edge meniscus highlight line + bright bottom rim
  float topEdge = (1.0 - isTop) * smoothstep(-0.14, -0.05, vWorldPos.y);
  float botEdge = (1.0 - isTop) * (1.0 - smoothstep(-1.12, -0.96, vWorldPos.y));
  col += vec3(0.84, 0.98, 1.0) * topEdge * 0.55;
  col = mix(col, vec3(0.24, 0.62, 0.80), botEdge * 0.35);

  float alpha = isTop > 0.5 ? uAlpha : (uAlpha * 0.78);
  fragColor = vec4(col, alpha);
}`;

// ---------------------------------------------------------------------------
// 7. Anime God Rays / Volumetric Light Shafts
// ---------------------------------------------------------------------------
export const RAY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUV;
uniform mat4 uVP;
uniform mat4 uModel;
out vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}`;

export const RAY_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
out vec4 fragColor;
void main() {
  float across = sin(vUV.x * 3.14159265);
  float fadeY = smoothstep(0.0, 0.25, vUV.y) * smoothstep(1.0, 0.15, vUV.y);
  float band = 0.72 + 0.28 * smoothstep(0.3, 0.7, sin(vUV.x * 9.0 + uTime * 0.25));
  float a = across * across * fadeY * band * uOpacity;
  if (a < 0.004) discard;
  fragColor = vec4(uColor, a);
}`;

// ---------------------------------------------------------------------------
// 8. Soft particle & ripple FX shader
// ---------------------------------------------------------------------------
export const FX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColSize; // rgb, size
uniform mat4 uVP;
uniform float uPixelRatio;
out vec3 vCol;
void main() {
  vCol = aColSize.rgb;
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 0.5);
  gl_PointSize = clamp(aColSize.a * uPixelRatio * 420.0 / dist, 1.5, 48.0);
}`;

export const FX_FS = `#version 300 es
precision highp float;
in vec3 vCol;
uniform sampler2D uTex;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  vec4 t = texture(uTex, gl_PointCoord);
  float a = t.a * uAlpha;
  if (a < 0.02) discard;
  fragColor = vec4(vCol, a);
}`;

// ---------------------------------------------------------------------------
// 9. Animated Stargazing Globe surface shader (swirling cosmic ribbons)
// ---------------------------------------------------------------------------
export const GLOBE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
uniform mat4 uVP;
uniform mat4 uModel;
out vec3 vLocal;
out vec3 vNorm;
out vec3 vWorldPos;
void main() {
  vLocal = normalize(aPos);
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uVP * wp;
}`;

export const GLOBE_FS = `#version 300 es
precision highp float;
in vec3 vLocal;
in vec3 vNorm;
in vec3 vWorldPos;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uPulse;
uniform float uNightFactor;
out vec4 fragColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);
  float fres = 1.0 - max(dot(N, V), 0.0);

  float swirl1 = sin(vLocal.x * 5.0 + vLocal.y * 4.0 + uTime * 1.1 + cos(vLocal.z * 6.0 - uTime * 0.7));
  float swirl2 = cos(vLocal.y * 7.0 - vLocal.z * 5.0 + uTime * 0.9);
  float ribbon = smoothstep(0.32, 0.72, (swirl1 * 0.55 + swirl2 * 0.45) * 0.5 + 0.5);

  vec3 deep = vec3(0.14, 0.34, 0.72);
  vec3 cyan = vec3(0.45, 0.88, 1.0);
  vec3 gold = vec3(1.0, 0.88, 0.56);

  vec3 col = mix(deep, cyan, ribbon);
  col = mix(col, gold, smoothstep(0.76, 0.95, ribbon + fres * 0.35));
  col += gold * uPulse * 0.72;
  col += cyan * pow(fres, 2.2) * (0.65 + uNightFactor * 0.45);
  col *= (1.05 + uNightFactor * 0.35 + uPulse * 0.55);

  fragColor = vec4(col, 0.96);
}`;
