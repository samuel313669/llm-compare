// WebGL 2 GLSL ES 3.00 shaders for:
//  - Instanced & static voxel geometry with anti-aliased grid micro-bevels, AO, and event lights
//  - Translucent voxel holographic glass
//  - Procedural deep-space skybox (deep cosmos, nebula lanes, crisp stars, ringed celestial giant)
//  - Conformal energy shield shells (deployment wave, hex/voxel lattice, Fresnel edge glow)
//  - View-aligned billboarded volumetric beams, thruster plumes, pulse bolts, CIWS tracers, missile trails, and shock orbs
//  - Multi-pass soft-knee HDR Bloom & ACES Filmic composite

export const VOXEL_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aMat;
layout(location = 3) in float aAO;

layout(location = 4) in vec4 iCol0;
layout(location = 5) in vec4 iCol1;
layout(location = 6) in vec4 iCol2;
layout(location = 7) in vec4 iCol3;
layout(location = 8) in vec4 iExtra; // x=emissiveMult, y=emberGlow, z=rimGlow, w=reserved

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormalWorld;
out vec3 vNormalLocal;
out float vMat;
out float vAO;
out vec4 vExtra;

void main() {
  mat4 model = mat4(iCol0, iCol1, iCol2, iCol3);
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vNormalWorld = normalize(mat3(model) * aNormal);
  vNormalLocal = aNormal;
  vMat = aMat;
  vAO = aAO;
  vExtra = iExtra;
  gl_Position = uViewProj * wp;
}
`;

export const VOXEL_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormalWorld;
in vec3 vNormalLocal;
in float vMat;
in float vAO;
in vec4 vExtra;

uniform vec3 uCamPos;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uFillTop;
uniform vec3 uFillBot;
uniform vec4 uPaletteAlbedo[16];
uniform vec4 uPaletteProp[16];
uniform vec4 uLightPosR[8];
uniform vec4 uLightCol[8];
uniform int uNumLights;
uniform float uTime;

layout(location = 0) out vec4 fragColor;

void main() {
  int mIdx = clamp(int(vMat + 0.5), 0, 15);
  vec4 albSpec = uPaletteAlbedo[mIdx];
  vec4 prop = uPaletteProp[mIdx];

  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uKeyDir);

  // Analytical anti-aliased voxel unit grid micro-bevel & panel seams
  vec3 absN = abs(vNormalLocal);
  vec2 uv = absN.x > 0.5 ? vLocalPos.zy : (absN.y > 0.5 ? vLocalPos.xz : vLocalPos.xy);
  vec2 fw = clamp(fwidth(uv), vec2(0.0005), vec2(0.45));
  float detailFade = 1.0 - smoothstep(0.12, 0.36, max(fw.x, fw.y));

  vec2 cell = fract(uv);
  vec2 edgeDist = min(cell, 1.0 - cell);
  float minEdge = min(edgeDist.x, edgeDist.y);
  float voxelSeam = 1.0 - smoothstep(0.0, max(fw.x, fw.y) * 1.35 + 0.035, minEdge);

  vec2 macroCell = fract(uv * 0.125);
  vec2 macroEdge = min(macroCell, 1.0 - macroCell);
  float macroSeam = 1.0 - smoothstep(0.0, max(fw.x, fw.y) * 0.25 + 0.014, min(macroEdge.x, macroEdge.y));

  vec3 albedo = albSpec.rgb;
  float cellHash = fract(sin(dot(floor(uv + 0.01), vec2(12.9898, 78.233))) * 43758.5453);
  if (mIdx >= 12) {
    albedo *= 0.85 + 0.30 * cellHash;
  } else if (mIdx <= 3) {
    albedo *= 0.94 + 0.10 * cellHash;
  }

  float seamDarken = mix(1.0, 1.0 - 0.18 * voxelSeam - 0.14 * macroSeam, detailFade);
  albedo *= seamDarken;

  float specStrength = albSpec.a;
  float roughness = prop.a;
  vec3 emissive = prop.rgb;

  if (mIdx >= 7 && mIdx <= 10) {
    emissive *= max(0.25, vExtra.x);
  } else if (mIdx == 15) {
    float eg = clamp(vExtra.y, 0.0, 2.5);
    vec3 emberCol = mix(vec3(1.0, 0.38, 0.06), vec3(0.45, 0.95, 1.0), smoothstep(0.85, 2.1, eg));
    emissive += emberCol * eg * (1.1 + 0.7 * cellHash);
    albedo = mix(albedo, vec3(0.04), clamp(eg * 0.5, 0.0, 0.65));
  }

  float ao = mix(0.28, 1.0, vAO);

  float ndlRaw = dot(N, L);
  float ndl = max(ndlRaw, 0.0);
  float wrapDiff = max(0.0, (ndlRaw + 0.18) / 1.18) * 0.14;

  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float shininess = mix(110.0, 8.0, roughness * roughness);
  float specNorm = (shininess + 8.0) / 25.1327;
  float spec = pow(ndh, shininess) * specNorm * specStrength * (0.20 + 0.80 * ndl) * 0.65;

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  float edgeRim = fresnel * specStrength * (0.25 + 0.75 * max(0.0, dot(N, -L) * 0.5 + 0.5));

  float hemi = N.y * 0.5 + 0.5;
  vec3 ambientCol = mix(uFillBot, uFillTop, hemi) * (0.50 + 0.50 * ao);

  vec3 color = albedo * (uKeyColor * (ndl * 1.05 + wrapDiff) * (0.45 + 0.55 * ao) + ambientCol);
  color += uKeyColor * spec * ao;
  color += vec3(0.24, 0.56, 0.90) * edgeRim * ao * 0.55;

  for (int i = 0; i < 8; i++) {
    if (i >= uNumLights) break;
    vec3 lVec = uLightPosR[i].xyz - vWorldPos;
    float dist = length(lVec);
    float rad = uLightPosR[i].w;
    if (dist < rad) {
      vec3 lDir = lVec / max(dist, 0.001);
      float att = 1.0 - dist / rad;
      att = att * att;
      float lNdl = max(dot(N, lDir), 0.0) * 0.85 + 0.15;
      vec3 lH = normalize(lDir + V);
      float lSpec = pow(max(dot(N, lH), 0.0), shininess * 0.7) * specStrength * 0.25;
      color += uLightCol[i].rgb * att * (albedo * lNdl + lSpec) * (0.5 + 0.5 * ao);
    }
  }

  if (vExtra.z > 0.001 && mIdx <= 5) {
    color += vec3(0.24, 0.84, 1.0) * vExtra.z * (0.22 + 0.78 * fresnel) * ao * 0.75;
  }

  color += emissive;

  // Deep-space depth blend only for ultra-distant fleet silhouettes
  float camDist = length(uCamPos - vWorldPos);
  float haze = 1.0 - exp(-max(0.0, camDist - 1100.0) * 0.00014);
  vec3 hazeCol = vec3(0.015, 0.028, 0.055);
  color = mix(color, hazeCol, clamp(haze * 0.45, 0.0, 0.45));

  fragColor = vec4(color, 1.0);
}
`;

export const HOLO_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aMat;
layout(location = 3) in float aAO;

layout(location = 4) in vec4 iCol0;
layout(location = 5) in vec4 iCol1;
layout(location = 6) in vec4 iCol2;
layout(location = 7) in vec4 iCol3;
layout(location = 8) in vec4 iExtra;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormalWorld;
out vec3 vNormalLocal;

void main() {
  mat4 model = mat4(iCol0, iCol1, iCol2, iCol3);
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vLocalPos = aPos;
  vNormalWorld = normalize(mat3(model) * aNormal);
  vNormalLocal = aNormal;
  gl_Position = uViewProj * wp;
}
`;

export const HOLO_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormalWorld;
in vec3 vNormalLocal;

uniform vec3 uCamPos;
uniform float uTime;

layout(location = 0) out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(uCamPos - vWorldPos);
  float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

  vec3 absN = abs(vNormalLocal);
  vec2 uv = absN.x > 0.5 ? vLocalPos.zy : (absN.y > 0.5 ? vLocalPos.xz : vLocalPos.xy);
  vec2 cell = fract(uv);
  float border = step(0.84, max(abs(cell.x - 0.5) * 2.0, abs(cell.y - 0.5) * 2.0));
  float scan = 0.72 + 0.28 * sin(vLocalPos.y * 1.4 - uTime * 3.8);
  float hLine = step(0.75, fract(vLocalPos.y * 0.5 - uTime * 0.6));

  vec3 baseCol = mix(vec3(0.14, 0.68, 0.96), vec3(0.58, 0.92, 1.15), border * 0.6 + hLine * 0.35);
  float alpha = clamp(0.20 + 0.28 * fresnel + 0.16 * border + 0.10 * hLine, 0.15, 0.68);

  fragColor = vec4(baseCol * scan, alpha);
}
`;

export const COSMOS_VERT = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.999999, 1.0);
}
`;

export const COSMOS_BAKE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec3 uKeyDir;

layout(location = 0) out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z
  );
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * noise3(p);
    p = p * 2.05 + vec3(1.7, 9.2, 4.3);
    a *= 0.5;
  }
  return s;
}

vec3 starLayer(vec3 dir, float scale, float density) {
  vec3 p = dir * scale;
  vec3 id = floor(p);
  vec3 f = fract(p) - 0.5;
  float h = hash31(id);
  if (h < density) return vec3(0.0);

  vec3 jitter = vec3(
    hash31(id + vec3(13.1, 0.0, 0.0)),
    hash31(id + vec3(0.0, 29.7, 0.0)),
    hash31(id + vec3(0.0, 0.0, 47.3))
  ) - 0.5;
  float d = length(f - jitter * 0.55);
  float bright = smoothstep(0.15, 0.015, d) * pow((h - density) / (1.0 - density), 2.0);

  float temp = fract(h * 17.3);
  vec3 col = mix(vec3(0.65, 0.84, 1.05), vec3(1.05, 0.84, 0.65), temp);
  return col * bright * 1.55;
}

void main() {
  float lon = (vUv.x - 0.5) * 6.283185307;
  float lat = (vUv.y - 0.5) * 3.141592654;
  float cl = cos(lat);
  vec3 dir = normalize(vec3(cl * sin(lon), sin(lat), cl * cos(lon)));

  vec3 bg = mix(vec3(0.003, 0.005, 0.013), vec3(0.009, 0.016, 0.034), clamp(dir.y * 0.5 + 0.5, 0.0, 1.0));

  float bandAxis = dot(dir, normalize(vec3(0.32, 0.86, -0.38)));
  float band = exp(-bandAxis * bandAxis * 5.8);
  float n1 = fbm3(dir * 3.8 + vec3(0.4, 0.1, 0.8));
  float rift = smoothstep(0.38, 0.72, noise3(dir * 7.8 - vec3(1.2, 0.5, 2.1)));

  vec3 nebTeal = vec3(0.022, 0.092, 0.155);
  vec3 nebIndigo = vec3(0.030, 0.045, 0.115);
  vec3 nebWarm = vec3(0.11, 0.055, 0.085);
  vec3 nebCol = mix(nebIndigo, nebTeal, smoothstep(0.32, 0.78, n1));
  nebCol = mix(nebCol, nebWarm, smoothstep(0.55, 0.9, n1 * band) * 0.5);

  bg += nebCol * band * (0.35 + 0.75 * n1) * (0.25 + 0.75 * rift);
  bg += vec3(0.012, 0.038, 0.068) * pow(max(0.0, n1 - 0.38), 2.0);

  vec3 stars = starLayer(dir, 130.0, 0.935) * 0.9 + starLayer(dir, 56.0, 0.982) * 1.85;

  // Ringed Gas Giant Planet positioned toward upper-left-forward sky
  vec3 planetDir = normalize(vec3(-0.56, 0.28, 0.78));
  float pRadius = 0.16;
  vec3 L = normalize(uKeyDir);

  float b = dot(dir, planetDir);
  float disc = b * b - (1.0 - pRadius * pRadius);

  vec3 ringN = normalize(vec3(0.28, 0.92, -0.26));
  float denom = dot(dir, ringN);
  float tRing = -dot(-planetDir, ringN) / (abs(denom) > 1e-4 ? denom : 1e-4);
  vec3 ringCol = vec3(0.0);
  float ringAlpha = 0.0;
  if (tRing > 0.0 && abs(denom) > 1e-4) {
    vec3 ringPt = dir * tRing - planetDir;
    float rDist = length(ringPt);
    if (rDist > pRadius * 1.28 && rDist < pRadius * 2.35) {
      float uR = (rDist - pRadius * 1.28) / (pRadius * 1.07);
      float bandPat = 0.55 + 0.45 * sin(uR * 48.0) * cos(uR * 17.0);
      float gap = smoothstep(0.03, 0.08, abs(uR - 0.62));
      float fadeEdge = smoothstep(0.0, 0.12, uR) * (1.0 - smoothstep(0.84, 1.0, uR));
      float proj = dot(ringPt, L);
      float perp = length(ringPt - L * proj);
      float shadow = (proj < 0.0) ? smoothstep(pRadius * 0.92, pRadius * 1.06, perp) : 1.0;
      ringAlpha = fadeEdge * gap * (0.20 + 0.34 * bandPat);
      ringCol = mix(vec3(0.18, 0.28, 0.42), vec3(0.62, 0.56, 0.48), bandPat) * (0.25 + 0.75 * shadow);
    }
  }

  vec3 col = bg + stars;

  if (disc > 0.0 && b > 0.0) {
    float tHit = b - sqrt(disc);
    vec3 hitPos = dir * tHit;
    vec3 pN = normalize(hitPos - planetDir);
    float ndl = max(dot(pN, L), 0.0);
    float wrap = max(0.0, dot(pN, L) + 0.20) * 0.09;
    float limb = pow(1.0 - max(dot(pN, -dir), 0.0), 2.8);

    float latP = dot(pN, ringN);
    float cloud = noise3(pN * 6.5 + vec3(latP * 4.0, 0.0, 0.0));
    vec3 pBase = mix(vec3(0.10, 0.18, 0.30), vec3(0.45, 0.48, 0.52), smoothstep(-0.6, 0.7, sin(latP * 20.0 + cloud * 3.0)));
    vec3 planetCol = pBase * (0.04 + ndl * 0.95 + wrap) + vec3(0.24, 0.68, 1.0) * limb * (0.24 + 0.76 * ndl);

    if (tRing > 0.0 && tRing < tHit) {
      col = mix(planetCol, ringCol, ringAlpha);
    } else {
      col = planetCol;
    }
  } else {
    float angDist = length(dir - planetDir * b);
    float halo = exp(-max(0.0, angDist - pRadius) * 28.0) * smoothstep(0.0, 0.5, dot(normalize(dir - planetDir), L) + 0.35);
    col += vec3(0.18, 0.52, 0.85) * halo * 0.36;
    if (ringAlpha > 0.0) {
      col = mix(col, ringCol, ringAlpha);
    }
  }

  fragColor = vec4(col, 1.0);
}
`;

export const COSMOS_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;

uniform mat4 uInvProj;
uniform mat4 uInvViewRot;
uniform sampler2D uSkyTex;

layout(location = 0) out vec4 fragColor;

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 viewRay = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 rdView = normalize(viewRay.xyz / viewRay.w);
  vec3 dir = normalize((uInvViewRot * vec4(rdView, 0.0)).xyz);

  float u = atan(dir.x, dir.z) * 0.15915494 + 0.5;
  float v = asin(clamp(dir.y, -0.9999, 0.9999)) * 0.318309886 + 0.5;
  fragColor = texture(uSkyTex, vec2(u, v));
}
`;

export const SHIELD_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

layout(location = 4) in vec4 iCol0;
layout(location = 5) in vec4 iCol1;
layout(location = 6) in vec4 iCol2;
layout(location = 7) in vec4 iCol3;
layout(location = 8) in vec4 iParams;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vUnitPos;
out vec3 vNormalWorld;
out vec4 vParams;

void main() {
  mat4 model = mat4(iCol0, iCol1, iCol2, iCol3);
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vUnitPos = aPos;
  vNormalWorld = normalize(transpose(inverse(mat3(model))) * aNormal);
  vParams = iParams;
  gl_Position = uViewProj * wp;
}
`;

export const SHIELD_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vUnitPos;
in vec3 vNormalWorld;
in vec4 vParams;

uniform vec3 uCamPos;
uniform float uTime;

layout(location = 0) out vec4 fragColor;

float hexVoxelGrid(vec2 p) {
  vec2 q = vec2(p.x * 2.0 * 0.5773503, p.y + p.x * 0.5773503);
  vec2 pi = floor(q);
  vec2 pf = fract(q);
  float v = mod(pi.x + pi.y, 3.0);
  float ca = step(1.0, v);
  float cb = step(2.0, v);
  vec2 ma = step(pf.xy, pf.yx);
  float e = dot(ma, 1.0 - pf.yx + ca * (pf.x + pf.y - 1.0) + cb * (pf.yx - 2.0 * pf.xy));
  return smoothstep(0.065, 0.012, e);
}

void main() {
  float deploy = vParams.x;
  float intensity = vParams.y;
  float seed = vParams.z;
  float rippleBoost = vParams.w;
  if (deploy <= 0.001 || intensity <= 0.001) discard;

  float waveFront = mix(1.22, -1.25, deploy);
  float distFromFront = vUnitPos.z - waveFront;
  if (distFromFront < 0.0) discard;

  float leadingEdge = exp(-distFromFront * 12.0) * smoothstep(1.0, 0.88, deploy);

  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(uCamPos - vWorldPos);
  float fresnel = pow(1.0 - abs(dot(N, V)), 3.0);

  float az = atan(vUnitPos.y, vUnitPos.x);
  vec2 uv = vec2(vUnitPos.z * 8.5, az * 4.2);
  float grid = hexVoxelGrid(uv);

  float flow1 = sin(vUnitPos.z * 12.0 + uTime * 4.8 + seed * 6.28) * 0.5 + 0.5;
  float flow2 = sin(vUnitPos.z * 28.0 - uTime * 7.5 + az * 3.0) * 0.5 + 0.5;
  float ripple = pow(flow1, 4.0) * 0.65 + pow(flow2, 6.0) * 0.35;

  // Sleek ultra-translucent face center, luminous contour lattice & Fresnel edge
  float faceBase = 0.012 + 0.055 * grid * (0.35 + 0.65 * flow1);
  float rimGlow = fresnel * (0.36 + 0.42 * grid + 0.28 * ripple);
  float crest = leadingEdge * (1.1 + 0.6 * grid);

  float alpha = clamp((faceBase + rimGlow + crest * 0.55) * intensity, 0.0, 0.72);

  vec3 colCyan = vec3(0.16, 0.78, 1.05);
  vec3 colHot = vec3(0.60, 0.96, 1.25);
  vec3 col = mix(colCyan, colHot, clamp(fresnel * 0.5 + crest * 0.85 + rippleBoost * 0.3, 0.0, 1.0));
  col *= (0.75 + 0.55 * grid + 0.45 * ripple + 1.2 * crest);

  fragColor = vec4(col * alpha * 1.1, alpha);
}
`;

// View-aligned billboarded volumetric VFX shader:
//  - Beams, plumes, pulse bolts, CIWS tracers, missile ribbons, dust: axial quad (aPos.x in [-1,1], aPos.z in [0,1])
//  - Impact orbs & muzzle flashes (kind == 3): spherical billboard quad (aPos.x, aPos.y in [-1,1])
export const VFX_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;

layout(location = 4) in vec4 iCol0;
layout(location = 5) in vec4 iCol1;
layout(location = 6) in vec4 iCol2;
layout(location = 7) in vec4 iCol3;
layout(location = 8) in vec4 iColor;
layout(location = 9) in vec4 iParam; // x=kind, y=phase, z=seed, w=softness

uniform mat4 uViewProj;
uniform vec3 uCamPos;

out vec2 vUv;
out vec3 vLocalPos;
out vec3 vWorldPos;
out vec4 vColor;
out vec4 vParam;

void main() {
  float kind = iParam.x;
  vec3 wp;

  if (abs(kind - 3.0) < 0.25) {
    // Radial camera-facing billboard quad for muzzle orbs & shock rings
    vec3 center = iCol3.xyz;
    float rad = length(iCol0.xyz);
    vec3 forward = normalize(uCamPos - center);
    vec3 refUp = abs(forward.y) > 0.96 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(refUp, forward));
    vec3 up = cross(forward, right);
    wp = center + (right * aPos.x + up * aPos.y) * rad;
    vLocalPos = aPos;
  } else {
    // Axial camera-facing ribbon quad from iCol3.xyz to iCol3.xyz + iCol2.xyz
    vec3 pStart = iCol3.xyz;
    vec3 axis = iCol2.xyz;
    float halfW = length(iCol0.xyz);
    float len = max(length(axis), 0.001);
    vec3 dir = axis / len;
    vec3 pSpine = pStart + axis * aPos.z;
    vec3 toCam = normalize(uCamPos - pSpine);
    vec3 side = cross(dir, toCam);
    float sLen = length(side);
    side = sLen > 1e-4 ? (side / sLen) : normalize(iCol0.xyz);
    wp = pSpine + side * (aPos.x * halfW);
    vLocalPos = aPos;
  }

  vUv = aUv;
  vWorldPos = wp;
  vColor = iColor;
  vParam = iParam;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const VFX_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
in vec3 vLocalPos;
in vec3 vWorldPos;
in vec4 vColor;
in vec4 vParam;

uniform float uTime;
uniform vec3 uCamPos;

layout(location = 0) out vec4 fragColor;

void main() {
  float kind = vParam.x;
  float phase = vParam.y;
  float seed = vParam.z;

  float rad = abs(vLocalPos.x);
  float along = clamp(vLocalPos.z, 0.0, 1.0);

  vec3 col = vColor.rgb;
  float alpha = vColor.a;

  if (kind < 0.5) {
    // 0: Main Beam / Laser Shaft (razor-sharp white-cyan core + flowing sheath + concentric pulse bands)
    float core = exp(-rad * rad * 18.0);
    float halo = exp(-rad * rad * 2.6) * 0.72;
    float filament = 0.75 + 0.25 * sin(along * 52.0 - uTime * 32.0 + rad * 5.0);
    float ringWave = pow(max(0.0, sin(along * 22.0 - uTime * 18.0)), 6.0);
    float ends = smoothstep(0.0, 0.025, along) * smoothstep(1.0, 0.96, along);
    float intensity = (core * 2.2 + halo * filament + ringWave * exp(-rad * rad * 3.5) * 1.15) * ends;
    col = mix(col, vec3(1.1, 1.2, 1.3), clamp(core * 0.9 + ringWave * 0.45, 0.0, 1.0));
    alpha *= intensity;
  } else if (kind < 1.5) {
    // 1: Thruster Plume (condensed bright throat at z=0, long tapering plasma tail toward z=1)
    float taper = mix(0.95, 0.22, along);
    float rNorm = rad / taper;
    float core = exp(-rNorm * rNorm * 8.0) * smoothstep(0.55, 0.0, along);
    float tail = exp(-rNorm * rNorm * 2.5) * pow(1.0 - along, 1.4);
    float flicker = 0.85 + 0.15 * sin(along * 24.0 + uTime * 16.0 + seed * 12.0);
    float startSoft = smoothstep(0.0, 0.04, along);
    col = mix(col, vec3(1.05, 1.15, 1.25), clamp(core * 0.85, 0.0, 1.0));
    alpha *= (core * 1.4 + tail * 0.75) * flicker * startSoft;
  } else if (kind < 2.5) {
    // 2: Pulse Bolt / CIWS Tracer / Missile Trail Ribbon
    float headZone = smoothstep(0.55, 0.96, along) * smoothstep(1.0, 0.92, along);
    float tailZone = smoothstep(0.0, 0.16, along) * smoothstep(1.0, 0.35, along);
    float core = exp(-rad * rad * 10.0) * headZone;
    float aura = exp(-rad * rad * 2.8) * (tailZone * 0.75 + headZone * 0.95);
    col = mix(col, vec3(1.15, 1.15, 1.1), clamp(core * 0.9, 0.0, 1.0));
    alpha *= (core * 1.85 + aura * 0.85);
  } else if (kind < 3.5) {
    // 3: Muzzle Charge Orb / Impact Shock Flash / Expanding Shock Ring
    float d = length(vLocalPos.xy);
    if (d > 1.0) discard;
    float orb = exp(-d * d * 7.5);
    float ring = exp(-pow(abs(d - clamp(phase, 0.15, 0.85)) * 7.5, 2.0)) * 0.75;
    float fadeOut = smoothstep(1.0, 0.65, d);
    col = mix(col, vec3(1.15, 1.12, 1.08), clamp(orb * 0.8, 0.0, 1.0));
    alpha *= (orb * 1.15 + ring) * fadeOut;
  } else {
    // 4: Space Dust Streak
    float streak = exp(-rad * rad * 6.5) * smoothstep(0.0, 0.15, along) * smoothstep(1.0, 0.85, along);
    alpha *= streak;
  }

  if (alpha <= 0.002) discard;
  fragColor = vec4(col * alpha, alpha);
}
`;

export const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BLOOM_PREFILTER_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelSize;
layout(location = 0) out vec4 fragColor;

void main() {
  vec3 c0 = texture(uTex, vUv + uTexelSize * vec2(-0.5, -0.5)).rgb;
  vec3 c1 = texture(uTex, vUv + uTexelSize * vec2( 0.5, -0.5)).rgb;
  vec3 c2 = texture(uTex, vUv + uTexelSize * vec2(-0.5,  0.5)).rgb;
  vec3 c3 = texture(uTex, vUv + uTexelSize * vec2( 0.5,  0.5)).rgb;
  vec3 c = (c0 + c1 + c2 + c3) * 0.25;

  float br = max(c.r, max(c.g, c.b));
  float thresh = 1.12;
  float knee = 0.42;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(soft, br - thresh) / max(br, 1e-5);
  fragColor = vec4(c * max(contrib, 0.0), 1.0);
}
`;

export const BLOOM_BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
layout(location = 0) out vec4 fragColor;

void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex1;
uniform sampler2D uBloomTex2;
layout(location = 0) out vec4 fragColor;

vec3 acesFilmic(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 hdr = texture(uSceneTex, vUv).rgb;
  vec3 b1 = texture(uBloomTex1, vUv).rgb;
  vec3 b2 = texture(uBloomTex2, vUv).rgb;

  // Crisp colored bloom around HDR emitters without washing out armor plates
  vec3 col = hdr + b1 * 0.24 + b2 * 0.30;
  col *= 0.94;

  vec2 d = vUv - 0.5;
  col *= 1.0 - dot(d, d) * 0.24;

  col = acesFilmic(col);
  col = pow(col, vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;
