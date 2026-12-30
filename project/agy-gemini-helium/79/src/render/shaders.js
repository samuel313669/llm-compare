// GLSL ES 3.00 shaders for Clear Sky Water Park (Summer Anime Voxel Rendering Pipeline)

export const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 aMeta;
uniform mat4 uLightVP;
uniform float uTime;
void main() {
  vec3 p = aPos;
  if (aMeta.x > 5.5 && aMeta.x < 7.5) {
    float sway = sin(uTime * 1.9 + p.x * 0.25 + p.z * 0.19) * 0.08;
    p.x += sway;
  }
  gl_Position = uLightVP * vec4(p, 1.0);
}`;

export const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

export const SKY_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vClip;
void main() {
  vClip = POS[gl_VertexID];
  gl_Position = vec4(POS[gl_VertexID], 0.9999, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vClip;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uZenithCol;
uniform vec3 uMidCol;
uniform vec3 uHorizonCol;
uniform vec3 uSunCol;
uniform float uTime;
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
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.07 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec4 farW = uInvVP * vec4(vClip, 1.0, 1.0);
  vec3 dir = normalize(farW.xyz / farW.w - uCamPos);
  float y = clamp(dir.y, -0.05, 1.0);

  // Crisp summer anime sky gradient
  vec3 sky = mix(uHorizonCol, uMidCol, smoothstep(-0.02, 0.28, y));
  sky = mix(sky, uZenithCol, smoothstep(0.24, 0.88, y));

  // Soft warm glow & sun disc
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunHalo = pow(sunDot, 12.0) * 0.28 + pow(sunDot, 96.0) * 0.55;
  float sunDisc = smoothstep(0.9985, 0.9993, sunDot) * 2.1;
  sky += uSunCol * (sunHalo + sunDisc);

  // High wispy cirrus streaks
  if (dir.y > 0.04) {
    vec2 cp = dir.xz / (dir.y + 0.16) * 1.45 + vec2(uTime * 0.004, uTime * 0.0015);
    float cirrus = smoothstep(0.56, 0.82, fbm(cp * vec2(0.7, 2.2)));
    sky = mix(sky, vec3(0.96, 0.99, 1.0), cirrus * 0.26 * smoothstep(0.04, 0.25, dir.y));

    // Towering sunlit anime cumulus cloud layer
    vec2 cUV = dir.xz / (dir.y + 0.20) * 1.15 + vec2(uTime * 0.011, -uTime * 0.005);
    float n1 = fbm(cUV);
    float n2 = fbm(cUV + normalize(uSunDir).xz * 0.14);
    float density = smoothstep(0.47, 0.63, n1);
    float horizonFade = smoothstep(0.02, 0.18, dir.y);
    float shade = clamp(0.52 + (n1 - n2) * 2.2 + smoothstep(0.0, 0.5, dir.y) * 0.25, 0.0, 1.0);
    vec3 cloudShadow = mix(vec3(0.68, 0.79, 0.93), uHorizonCol * 0.96, 0.28);
    vec3 cloudLit = vec3(1.0, 0.995, 0.985) + uSunCol * pow(sunDot, 6.0) * 0.18;
    vec3 cloudCol = mix(cloudShadow, cloudLit, shade);
    // Crisp luminous rim edge facing sun
    cloudCol += vec3(0.95, 0.98, 1.0) * (1.0 - density) * smoothstep(0.40, 0.54, n1) * 0.25;
    sky = mix(sky, cloudCol, density * horizonFade * 0.92);
  }

  fragColor = vec4(sky, 1.0);
}`;

const VOXEL_COMMON_FS = `
float voxHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float cloudNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float sampleCloudShadow(vec2 xz, float time) {
  vec2 p = xz * 0.0085 + vec2(time * 0.014, time * 0.006);
  float n = cloudNoise2(p) * 0.6 + cloudNoise2(p * 2.1 + 7.3) * 0.4;
  return 1.0 - smoothstep(0.57, 0.72, n) * 0.24;
}
float caustics(vec2 uv, float t) {
  vec2 p1 = uv * 0.62 + vec2(t * 0.28, -t * 0.19);
  vec2 p2 = uv * 0.51 + vec2(-t * 0.22, t * 0.24);
  float a = abs(sin(p1.x * 2.2 + sin(p1.y * 2.0)) * cos(p1.y * 2.1 + cos(p1.x * 1.9)));
  float b = abs(sin(p2.x * 2.0 - cos(p2.y * 2.2)) * cos(p2.y * 2.3 + sin(p2.x * 2.0)));
  return pow(clamp(1.0 - min(a, b), 0.0, 1.0), 4.0);
}
float calcShadow(sampler2D sMap, vec4 sc, vec3 n, vec3 l) {
  vec3 proj = sc.xyz / sc.w;
  proj = proj * 0.5 + 0.5;
  if (proj.z > 1.0 || proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0) return 1.0;
  float bias = max(0.0018, 0.0052 * (1.0 - max(dot(n, l), 0.0)));
  vec2 texel = vec2(1.0 / 2048.0);
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(sMap, proj.xy + vec2(float(x), float(y)) * texel).r;
      sum += (proj.z - bias > d) ? 0.0 : 1.0;
    }
  }
  return sum / 9.0;
}
`;

export const VOXEL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aAO;
layout(location = 4) in vec4 aMeta; // matType, voxScale, wet, emissive

uniform mat4 uVP;
uniform mat4 uLightVP;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out float vAO;
out vec4 vMeta;
out vec4 vShadowCoord;

void main() {
  vec3 p = aPos;
  // Subtle gentle wind sway for palm fronds, shrubs & fabric canopies
  if (aMeta.x > 5.5 && aMeta.x < 6.5) {
    float w = sin(uTime * 1.8 + p.x * 0.24 + p.z * 0.19) * 0.095 + cos(uTime * 2.5 + p.z * 0.35) * 0.035;
    float hFactor = clamp((p.y - 2.4) * 0.12, 0.0, 1.0);
    p.x += w * hFactor;
    p.z += w * 0.65 * hFactor;
  } else if (aMeta.x > 6.5 && aMeta.x < 7.5 && p.y > 4.2) {
    p.x += sin(uTime * 2.6 + p.x * 0.4 + p.z * 0.3) * 0.03;
  }
  vWorldPos = p;
  vNorm = aNorm;
  vCol = aCol;
  vAO = aAO;
  vMeta = aMeta;
  vShadowCoord = uLightVP * vec4(p, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;

export const VOXEL_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vCol;
in float vAO;
in vec4 vMeta;
in vec4 vShadowCoord;

uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uShadowTint;
uniform vec3 uFogCol;
uniform float uFogDensity;
uniform float uTime;
uniform float uIsGlass;
out vec4 fragColor;

${VOXEL_COMMON_FS}

void main() {
  vec3 n = normalize(vNorm);
  vec3 l = normalize(uSunDir);
  vec3 v = normalize(uCamPos - vWorldPos);
  vec3 h = normalize(l + v);
  float matType = vMeta.x;
  float voxScale = max(0.125, vMeta.y);
  float wet = vMeta.z;
  float emissive = vMeta.w;

  // Anti-aliased world-space voxel cell brightness variation & crisp micro-seam!
  vec3 cellP = floor((vWorldPos - n * 0.02) / voxScale);
  float cellRand = (voxHash(cellP) - 0.5) * 0.048;
  vec2 fPos = fract((vWorldPos.xz * abs(n.y) + vWorldPos.xy * abs(n.z) + vWorldPos.zy * abs(n.x)) / voxScale);
  vec2 fw = fwidth((vWorldPos.xz * abs(n.y) + vWorldPos.xy * abs(n.z) + vWorldPos.zy * abs(n.x)) / voxScale);
  float seamFade = 1.0 - smoothstep(0.18, 0.45, max(fw.x, fw.y));
  float edgeDist = min(min(fPos.x, 1.0 - fPos.x), min(fPos.y, 1.0 - fPos.y));
  float seamAmt = (matType > 1.5 && matType < 2.5) ? 0.095 : 0.038;
  float seam = 1.0 - (1.0 - smoothstep(0.0, 0.085, edgeDist)) * seamAmt * seamFade;

  // Base sRGB -> linear approximation
  vec3 base = pow(clamp(vCol, 0.0, 1.0), vec3(2.2));
  base *= (1.0 + cellRand * seamFade) * seam;
  // Slightly deepen wet rocks/sand/tiles
  if (wet > 0.05 && matType != 1.0) base *= mix(1.0, 0.85, wet * 0.72);

  // Subtle wood plank stripe
  if (matType > 2.5 && matType < 3.5) {
    float plank = sin(vWorldPos.z * 6.28) * 0.045;
    base *= (1.0 + plank * seamFade);
  }

  // Transparent glass slide tube shading!
  if (uIsGlass > 0.5) {
    float ndv = max(dot(n, v), 0.0);
    float fres = pow(1.0 - ndv, 2.0);
    float spec = pow(max(dot(n, h), 0.0), 80.0);
    vec3 col = mix(vec3(0.28, 0.82, 1.0), vec3(0.95, 0.99, 1.0), fres) + uSunCol * spec * 1.4;
    float alpha = clamp(0.18 + fres * 0.38 + spec * 0.30, 0.14, 0.65);
    fragColor = vec4(col, alpha);
    return;
  }

  // Self-lit crystals, rank lights, countdown glow, black-hole stars
  if (emissive > 0.15) {
    float pulse = 0.92 + 0.12 * sin(uTime * 3.0 + vWorldPos.x * 0.5 + vWorldPos.z * 0.5);
    vec3 glow = base * (1.0 + emissive * 1.45 * pulse);
    fragColor = vec4(glow, 1.0);
    return;
  }

  // Wrapped soft anime diffuse + PCF shadow + drifting cumulus cloud shadows!
  float ndl = dot(n, l);
  float wrapDiff = clamp((ndl + 0.14) / 1.14, 0.0, 1.0);
  float shad = calcShadow(uShadowMap, vShadowCoord, n, l);
  float cloudShad = sampleCloudShadow(vWorldPos.xz, uTime);
  float sunVis = shad * cloudShad;

  // Ambient hemisphere: crisp sky-lavender-blue above + cool cyan water bounce below!
  float upMix = n.y * 0.5 + 0.5;
  vec3 waterBounce = vec3(0.18, 0.56, 0.72) * 0.30;
  vec3 ambient = mix(waterBounce, pow(uSkyAmb, vec3(2.2)) * 0.44, upMix);
  float faceShade = n.y > 0.5 ? 1.04 : (n.y < -0.5 ? 0.76 : (abs(n.x) > 0.5 ? 0.93 : 0.85));

  // Soft blue-violet shadows keeping sunlit whites sparkling and shadows crisp!
  vec3 direct = uSunCol * wrapDiff * sunVis * 1.06;
  vec3 shadowTintLin = pow(uShadowTint, vec3(2.2));
  vec3 color = base * (ambient * mix(shadowTintLin * 1.18, vec3(1.0), 0.35 + 0.65 * upMix) + direct) * vAO * faceShade;

  // Animated dancing caustics projected onto underwater floors & wet pool walls!
  if (vWorldPos.y < 1.72 && wet > 0.55) {
    float c = caustics(vWorldPos.xz + vWorldPos.y * 0.3, uTime);
    color += vec3(0.28, 0.88, 1.0) * c * 0.48 * cloudShad;
  }

  // Crisp sky-facing rim light to pop slides, towers & palms off the sky
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * smoothstep(-0.1, 0.7, n.y);
  color += vec3(0.38, 0.78, 1.0) * rim * 0.16;

  // Material-specific wet/fiberglass/tile/metal highlights
  float specPower = 22.0;
  float specGain = 0.0;
  if (matType > 0.5 && matType < 1.5) { specPower = 68.0; specGain = 0.42 + wet * 0.36; }
  else if (matType > 1.5 && matType < 2.5) { specPower = 52.0; specGain = 0.10 + wet * 0.28; }
  else if (matType > 7.5) { specPower = 96.0; specGain = 0.72; }
  else if (wet > 0.3) { specPower = 44.0; specGain = wet * 0.22; }
  float spec = pow(max(dot(n, h), 0.0), specPower) * specGain * sunVis;
  color += uSunCol * spec;

  // Gentle sunny aerial perspective into bright sky-blue horizon
  float dist = length(uCamPos - vWorldPos);
  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 1.65));
  color = mix(color, pow(uFogCol, vec3(2.2)), clamp(fogF, 0.0, 0.78));

  fragColor = vec4(color, 1.0);
}`;

export const INSTANCED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aVertCol;

// Per-instance attributes (divisor=1)
layout(location = 3) in vec4 aIPosScale; // x,y,z, unused
layout(location = 4) in vec3 aIScale;
layout(location = 5) in vec3 aICol;
layout(location = 6) in vec3 aIRot; // yaw(Y), pitch(X), roll(Z)

uniform mat4 uVP;
uniform mat4 uLightVP;
out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out float vAO;
out vec4 vMeta;
out vec4 vShadowCoord;

vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
vec3 rotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c*p.x - s*p.y, s*p.x + c*p.y, p.z); }

void main() {
  vec3 sp = aPos * aIScale;
  sp = rotZ(sp, aIRot.z);
  sp = rotX(sp, aIRot.y);
  sp = rotY(sp, aIRot.x);
  vec3 wp = sp + aIPosScale.xyz;

  vec3 n = aNorm;
  n = rotZ(n, aIRot.z);
  n = rotX(n, aIRot.y);
  n = rotY(n, aIRot.x);

  vWorldPos = wp;
  vNorm = normalize(n);
  // Tint white stripe pattern on swim rings cleanly!
  vCol = mix(aICol, vec3(0.99, 0.99, 1.0), smoothstep(0.95, 0.99, aVertCol.r) * step(0.95, aVertCol.b));
  vAO = 0.96;
  vMeta = vec4(1.0, 0.125, 0.65, 0.0);
  vShadowCoord = uLightVP * vec4(wp, 1.0);
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aInfo; // x=depth, y=poolType (0 ocean,1 wave,2 river,3 pool,4 surf,5 slide), z=unused
layout(location = 3) in vec2 aFlow;

uniform mat4 uVP;
uniform float uTime;
uniform float uWaveActive;
uniform float uWaveLocalT;

out vec3 vWorldPos;
out vec3 vNorm;
out float vDepth;
out float vPoolType;
out vec2 vFlow;
out float vFoam;

void main() {
  vec3 p = aPos;
  vec3 n = aNorm;
  float foam = 0.0;
  float pt = aInfo.y;

  if (pt < 0.5) {
    // Ocean bay rolling swells
    float w = sin(p.x * 0.075 + uTime * 0.95) * 0.22 + cos(p.z * 0.09 - uTime * 0.75) * 0.18;
    p.y += w;
    n = normalize(vec3(-cos(p.x * 0.075 + uTime * 0.95) * 0.02, 1.0, sin(p.z * 0.09 - uTime * 0.75) * 0.02));
  } else if (pt > 0.5 && pt < 1.5) {
    // Super Wave Pool! Exact match with events.js sampleWaveHeight
    float h = sin(p.z * 0.55 - uTime * 1.8 + p.x * 0.12) * 0.05 + cos(p.x * 0.35 + uTime * 1.1) * 0.03;
    float dhdz = cos(p.z * 0.55 - uTime * 1.8 + p.x * 0.12) * 0.027;
    if (uWaveActive > 0.5) {
      float shallow = clamp((p.z + 8.0) / 36.0, 0.0, 1.0);
      float speed = 7.2;
      for (int w = 0; w < 5; w++) {
        float start = float(w) * 1.05;
        float frontZ = -8.0 + (uWaveLocalT - start) * speed;
        float dz = p.z - frontZ;
        if (dz > -6.0 && dz < 4.5 && uWaveLocalT > start - 0.5) {
          float amp = (0.38 + float(w) * 0.14) * (0.7 + 0.55 * shallow);
          float width = max(1.1, 3.2 - shallow * 1.4);
          float crest = exp(-(dz * dz) / width);
          float env = smoothstep(0.0, 0.7, uWaveLocalT - start) * (1.0 - smoothstep(26.5, 31.5, frontZ));
          float contrib = amp * crest * env;
          h += contrib;
          dhdz += contrib * (-2.0 * dz / width);
          if (crest > 0.45 && env > 0.2) {
            foam = max(foam, (crest - 0.45) * 1.8 * (0.4 + shallow * 0.85) * env);
          }
        }
      }
      if (p.z > 23.0 && uWaveLocalT > 3.5) {
        foam = max(foam, 0.58 * smoothstep(23.0, 27.5, p.z) * smoothstep(3.5, 5.0, uWaveLocalT));
      }
    }
    p.y += h;
    n = normalize(vec3(0.0, 1.0, -dhdz * 0.75));
  } else if (pt > 1.5 && pt < 2.5) {
    // Lazy River subtle drifting ripples
    p.y += sin((p.x + p.z) * 0.65 - uTime * 2.2) * 0.03;
  } else if (pt > 2.5 && pt < 3.5) {
    // Calm pools
    p.y += sin(p.x * 0.8 + uTime * 1.6) * 0.02 + cos(p.z * 0.7 - uTime * 1.4) * 0.02;
  } else if (pt > 3.5 && pt < 4.5) {
    // Surf Simulator rushing sheet wave
    p.y += sin(p.x * 1.8 + uTime * 8.0) * 0.05;
    foam = smoothstep(93.5, 98.0, p.x) * 0.75;
  }

  vWorldPos = p;
  vNorm = normalize(n);
  vDepth = aInfo.x;
  vPoolType = pt;
  vFlow = aFlow;
  vFoam = foam;
  gl_Position = uVP * vec4(p, 1.0);
}`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in float vDepth;
in float vPoolType;
in vec2 vFlow;
in float vFoam;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uHorizonCol;
uniform vec3 uFogCol;
uniform float uFogDensity;
uniform float uTime;
out vec4 fragColor;

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y);
}

void main() {
  vec2 flowOff = vFlow * uTime * (vPoolType > 4.5 ? 1.8 : 0.75);
  vec2 uv = vWorldPos.xz * (vPoolType < 0.5 ? 0.14 : 0.42) - flowOff;
  // Crisp smooth animated water micro-normal
  float r1 = noise2(uv + vec2(uTime * 0.35, -uTime * 0.25));
  float r2 = noise2(uv * 1.9 - vec2(uTime * 0.45, uTime * 0.30));
  vec3 n = normalize(vNorm + vec3((r1 - 0.5) * 0.18, 0.0, (r2 - 0.5) * 0.18));
  vec3 v = normalize(uCamPos - vWorldPos);
  vec3 l = normalize(uSunDir);
  vec3 h = normalize(l + v);

  float ndv = max(dot(n, v), 0.0);
  float fres = pow(1.0 - ndv, 3.2);

  // Vivid summer anime water: sparkling turquoise shallow -> crystal azure deep!
  float depthMix = clamp(vDepth / (vPoolType < 0.5 ? 5.2 : 1.75), 0.0, 1.0);
  vec3 shallowCol = vPoolType < 0.5 ? vec3(0.03, 0.50, 0.72) : vec3(0.06, 0.72, 0.90);
  vec3 deepCol    = vPoolType < 0.5 ? vec3(0.015, 0.24, 0.62) : vec3(0.02, 0.34, 0.82);
  vec3 base = mix(shallowCol, deepCol, depthMix);

  // Sky + cumulus reflection strongest at grazing angles
  vec3 reflDir = reflect(-v, n);
  vec3 skyRefl = mix(vec3(0.36, 0.78, 0.98), vec3(0.08, 0.45, 0.94), clamp(reflDir.y, 0.0, 1.0));
  float cloudRefl = smoothstep(0.56, 0.72, noise2(reflDir.xz * 2.1 + uTime * 0.02));
  skyRefl = mix(skyRefl, vec3(0.95, 0.98, 1.0), cloudRefl * 0.30);
  vec3 col = mix(base, skyRefl, clamp(0.14 + fres * 0.48, 0.0, 0.68));

  // Crisp bright sun glints + anime star-like water sparkles!
  float spec = pow(max(dot(n, h), 0.0), 150.0) * 1.9;
  float spark = smoothstep(0.935, 0.992, noise2(vWorldPos.xz * 1.9 + vec2(uTime * 1.4, -uTime * 1.1))) * smoothstep(0.45, 0.92, dot(n, h));
  col += uSunCol * (spec + spark * 1.85);

  // Wave crest & surf foam (crisp pale-cyan white bands!)
  float foamAmt = clamp(vFoam * 1.35, 0.0, 1.0);
  if (vPoolType < 0.5 && length(vWorldPos.xz) > 130.0 && length(vWorldPos.xz) < 194.0) {
    foamAmt = max(foamAmt, smoothstep(0.60, 0.76, r1 + r2 * 0.5) * 0.36);
  }
  if (vPoolType > 4.5) {
    float streak = smoothstep(0.58, 0.84, noise2(vec2(vWorldPos.x * 0.9, vWorldPos.z * 0.4) - flowOff * 2.0));
    foamAmt = max(foamAmt, streak * 0.58);
  }
  col = mix(col, vec3(0.92, 0.99, 1.0), foamAmt);

  // Transparent pool alpha letting caustic-lit pool floors shine through!
  float alpha = vPoolType < 0.5 ? 0.94 : clamp(mix(0.60, 0.84, depthMix) + fres * 0.14 + foamAmt * 0.32, 0.56, 0.96);
  if (vPoolType > 4.5) alpha = 0.72;

  // Aerial perspective
  float dist = length(uCamPos - vWorldPos);
  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 1.65));
  col = mix(col, pow(uFogCol, vec3(2.2)), clamp(fogF, 0.0, 0.80));

  fragColor = vec4(col, alpha);
}`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
// Instance: x,y,z,scale + r,g,b,alpha
layout(location = 2) in vec4 aIPosScale;
layout(location = 3) in vec4 aIColAlpha;
uniform mat4 uVP;
out vec3 vCol;
out float vAlpha;
out vec3 vNorm;
void main() {
  // Strictly axis-aligned (NEVER tumbles!)
  vec3 wp = aPos * aIPosScale.w + aIPosScale.xyz;
  vCol = aIColAlpha.rgb;
  vAlpha = aIColAlpha.a;
  vNorm = aNorm;
  gl_Position = uVP * vec4(wp, 1.0);
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vCol;
in float vAlpha;
in vec3 vNorm;
uniform vec3 uSunDir;
out vec4 fragColor;
void main() {
  float lit = 0.72 + 0.32 * max(dot(normalize(vNorm), normalize(uSunDir)), 0.0);
  fragColor = vec4(pow(vCol, vec3(2.2)) * lit, vAlpha);
}`;

export const SIGN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in vec3 aNorm;
uniform mat4 uVP;
out vec2 vUV;
out vec3 vNorm;
void main() {
  vUV = aUV;
  vNorm = aNorm;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

export const SIGN_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec3 vNorm;
uniform sampler2D uTex;
uniform vec3 uSunDir;
uniform float uEmissive;
out vec4 fragColor;
void main() {
  vec4 t = texture(uTex, vUV);
  if (t.a < 0.08) discard;
  vec3 col = pow(t.rgb, vec3(2.2));
  float lit = 0.85 + 0.22 * max(dot(normalize(vNorm), normalize(uSunDir)), 0.0);
  col = col * (lit + uEmissive * 0.7);
  fragColor = vec4(col, t.a);
}`;

export const POST_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUV;
void main() {
  vUV = POS[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}`;

export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  vec3 c = texture(uScene, vUV).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(uThreshold, uThreshold + 0.55, luma);
  fragColor = vec4(c * soft, 1.0);
}`;

export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec3 sum = texture(uTex, vUV).rgb * 0.227027;
  sum += texture(uTex, vUV + uDir * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUV - uDir * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUV + uDir * 3.2308).rgb * 0.070270;
  sum += texture(uTex, vUV - uDir * 3.2308).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomStrength;
uniform float uExposure;
out vec4 fragColor;

vec3 softAnimeTonemap(vec3 x) {
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}
void main() {
  vec3 hdr = texture(uScene, vUV).rgb * uExposure;
  vec3 bloom = texture(uBloom, vUV).rgb * uBloomStrength;
  vec3 mapped = softAnimeTonemap(hdr + bloom);
  float lum = dot(mapped, vec3(0.299, 0.587, 0.114));
  mapped = mix(vec3(lum), mapped, 1.24);
  vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(srgb, 1.0);
}`;
