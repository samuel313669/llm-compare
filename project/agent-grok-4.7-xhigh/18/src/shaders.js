'use strict';

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;

void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform mat3 uCamBasis;
uniform float uTanHalfFov;
uniform float uMass;
uniform float uSpin;
uniform float uExposure;
uniform float uBloom;
uniform float uScheme;

varying vec2 vUv;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;
const int MAX_STEPS = 168;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    sum += amp * noise2(p);
    p = rot * p * 2.03 + 11.7;
    amp *= 0.5;
  }
  return sum;
}

float vnoisePolar(vec2 p, float periodX) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, periodX);
  float x1 = mod(i.x + 1.0, periodX);
  float a = hash21(vec2(x0, i.y) + 0.17);
  float b = hash21(vec2(x1, i.y) + 0.17);
  float c = hash21(vec2(x0, i.y + 1.0) + 0.17);
  float d = hash21(vec2(x1, i.y + 1.0) + 0.17);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float polarFbm(float phi, float logRad, float angularCells, float radialCells) {
  float sum = 0.0;
  float amp = 0.54;
  float px = phi / TAU * angularCells;
  float py = logRad * radialCells;
  float period = angularCells;
  for (int i = 0; i < 5; i++) {
    sum += amp * vnoisePolar(vec2(px, py), period);
    px = px * 2.0 + 17.3;
    py = py * 2.0 + 9.1;
    period *= 2.0;
    amp *= 0.5;
  }
  return sum;
}

float hash31(vec3 p) {
  p = fract(p * vec3(123.34, 456.21, 789.13));
  p += dot(p, p.yzx + 45.32);
  return fract((p.x + p.y) * p.z);
}

vec3 starField(vec3 dir) {
  vec3 p = dir * 210.0;
  vec3 cell = floor(p);
  vec3 f = fract(p) - 0.5;
  float rnd = hash31(cell);
  vec3 offs = (vec3(hash31(cell + 17.1), hash31(cell + 53.7), hash31(cell + 91.3)) - 0.5) * 0.72;
  float d = length(f - offs);
  float star = smoothstep(0.085, 0.0, d) * step(0.965, rnd);
  float glow = exp(-d * 18.0) * step(0.988, rnd) * 0.38;
  float twinkle = 0.84 + 0.16 * sin(uTime * 1.6 + rnd * 41.0);
  vec3 warm = vec3(1.0, 0.74, 0.48);
  vec3 cool = vec3(0.70, 0.84, 1.0);
  vec3 tint = mix(warm, cool, hash31(cell + 9.4));
  if (uScheme > 0.5 && uScheme < 1.5) {
    tint = mix(vec3(0.62, 0.88, 1.0), vec3(0.86, 0.76, 1.0), hash31(cell + 9.4));
  } else if (uScheme > 1.5) {
    tint = mix(vec3(1.0, 0.42, 0.28), vec3(1.0, 0.78, 0.42), hash31(cell + 9.4));
  }
  float mag = (0.42 + 1.55 * hash31(cell + 13.1)) * twinkle;
  return tint * (star + glow) * mag;
}

vec3 sky(vec3 dir) {
  vec3 baseCol = vec3(0.0004, 0.0006, 0.0018);
  vec3 bandA = vec3(0.0045, 0.0070, 0.022);
  vec3 bandB = vec3(0.0090, 0.0065, 0.0040);
  vec3 coreCol = vec3(0.040, 0.052, 0.090);
  if (uScheme > 0.5 && uScheme < 1.5) {
    baseCol = vec3(0.0003, 0.0008, 0.0024);
    bandA = vec3(0.0030, 0.014, 0.038);
    bandB = vec3(0.010, 0.008, 0.040);
    coreCol = vec3(0.022, 0.055, 0.095);
  } else if (uScheme > 1.5) {
    baseCol = vec3(0.0010, 0.0002, 0.0002);
    bandA = vec3(0.018, 0.004, 0.002);
    bandB = vec3(0.022, 0.008, 0.003);
    coreCol = vec3(0.080, 0.018, 0.008);
  }

  vec3 col = baseCol;
  vec3 bandNormal = normalize(vec3(0.22, 0.86, -0.46));
  float band = exp(-pow(dot(dir, bandNormal) / 0.38, 2.0));
  float cloud = fbm2(vec2(dir.x * 4.2 + dir.y * 2.1, dir.z * 4.2 - dir.y * 1.4));
  float cloudFine = fbm2(dir.xz * 9.5 + dir.y * 4.0 + cloud * 1.8);
  col += mix(bandA, bandB, smoothstep(0.40, 0.72, cloud)) * band * (0.18 + 0.82 * cloudFine);
  col += bandA * cloud * 0.18;

  vec3 lensCoreDir = normalize(-uCamPos);
  float axis = max(dot(dir, lensCoreDir), 0.0);
  float core = pow(axis, 180.0);
  float halo = pow(axis, 58.0);
  float coreNoise = 0.40 + 0.80 * fbm2(dir.xy * 8.0 + dir.z * 4.5);
  col += coreCol * (core * 2.4 + halo * 0.06) * coreNoise;
  col += starField(dir);
  return col;
}

vec3 ramp5(vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 col = mix(c0, c1, smoothstep(0.0, 0.26, t));
  col = mix(col, c2, smoothstep(0.22, 0.52, t));
  col = mix(col, c3, smoothstep(0.48, 0.78, t));
  col = mix(col, c4, smoothstep(0.74, 1.0, t));
  return col;
}

vec3 diskPalette(float t) {
  if (uScheme > 0.5 && uScheme < 1.5) {
    return ramp5(
      vec3(0.02, 0.03, 0.16),
      vec3(0.04, 0.12, 0.48),
      vec3(0.08, 0.32, 0.92),
      vec3(0.28, 0.62, 1.0),
      vec3(0.78, 0.94, 1.0),
      t
    );
  }
  if (uScheme > 1.5) {
    return ramp5(
      vec3(0.08, 0.01, 0.01),
      vec3(0.42, 0.04, 0.02),
      vec3(0.92, 0.16, 0.04),
      vec3(1.0, 0.42, 0.08),
      vec3(1.0, 0.86, 0.42),
      t
    );
  }
  return ramp5(
    vec3(0.12, 0.01, 0.002),
    vec3(0.62, 0.06, 0.01),
    vec3(0.98, 0.24, 0.02),
    vec3(1.0, 0.52, 0.08),
    vec3(1.0, 0.86, 0.42),
    t
  );
}

vec3 ringTint() {
  if (uScheme > 0.5 && uScheme < 1.5) return vec3(0.72, 0.92, 1.0);
  if (uScheme > 1.5) return vec3(1.0, 0.46, 0.28);
  return vec3(1.0, 0.82, 0.56);
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec4 sampleDisk(vec3 hitPos, vec3 hitDir, float rs) {
  float r = length(hitPos.xz);
  float inR = 3.05 * rs;
  float outR = 11.4 * rs;
  if (r < inR || r > outR) return vec4(0.0);

  float u = clamp((r - inR) / (outR - inR), 0.0, 1.0);
  float phi = atan(hitPos.z, hitPos.x);
  float logR = log(max(r / rs, 0.001));
  float rSafe = max(r, inR);
  float omega = 1.15 * pow(inR / rSafe, 1.5) * max(uSpin, 0.0);
  float phiFlow = phi - uTime * omega;

  float warp = polarFbm(phiFlow + 0.7, logR + 1.8, 3.0, 2.0);
  float phiWarp = phiFlow + (warp - 0.5) * 1.35;
  float n1 = polarFbm(phiWarp, logR, 6.0, 3.2);
  float n2 = polarFbm(phiWarp + 1.7, logR + 4.4, 13.0, 6.0);
  float n3 = polarFbm(phiWarp + 3.9, logR + 8.2, 24.0, 11.0);
  float combined = n1 * 0.62 + n2 * 0.38;
  float billow = smoothstep(0.36, 0.64, combined);
  float ridge = 1.0 - clamp(abs(combined + n3 * 0.32 - 0.55) * 6.8, 0.0, 1.0);
  float vein = pow(ridge, 1.85);
  float streaks = pow(clamp((combined - 0.38) * 3.2, 0.0, 1.0), 1.7);

  float innerEdge = smoothstep(inR, inR + 0.10 * rs, r);
  float outerEdge = 1.0 - smoothstep(outR - 2.4 * rs, outR, r);
  float radialEnv = innerEdge * outerEdge;
  float thickness = 0.085 * rs * (0.70 + 0.55 * r / outR);
  float height = exp(-hitPos.y * hitPos.y / max(thickness * thickness, 0.0008));

  float tempBase = pow(1.0 - u, 1.38);
  float beta = clamp(sqrt(rs / (2.2 * rSafe)), 0.0, 0.58) * clamp(uSpin, 0.0, 1.35);
  vec3 velDir = normalize(vec3(-hitPos.z, 0.0, hitPos.x));
  float cosT = dot(velDir, -normalize(hitDir));
  float gamma = inversesqrt(max(1.0 - beta * beta, 0.12));
  float dopplerD = 1.0 / (gamma * max(1.0 - beta * cosT, 0.22));
  float boost = clamp(pow(dopplerD, 2.35), 0.28, 2.65);
  float shiftAmt = clamp(0.5 + 0.62 * (dopplerD - 1.0), 0.0, 1.0);
  float temp = clamp(tempBase * mix(0.62, 1.34, shiftAmt) + vein * 0.12 * billow, 0.0, 1.0);
  vec3 col = diskPalette(temp);

  float approach = clamp(cosT * beta * 2.6, 0.0, 1.0);
  float recede = clamp(-cosT * beta * 2.6, 0.0, 1.0);
  if (uScheme < 0.5) {
    col = mix(col, vec3(1.0, 0.92, 0.72), smoothstep(0.16, 0.0, u) * 0.28);
    col = mix(col, col * vec3(0.88, 0.96, 1.10) + vec3(0.01, 0.02, 0.04), approach * 0.42);
    col = mix(col, col * vec3(1.08, 0.52, 0.26), recede * 0.55);
  } else if (uScheme < 1.5) {
    col = mix(col, vec3(0.86, 0.96, 1.0), smoothstep(0.14, 0.0, u) * 0.26);
    col = mix(col, col * vec3(1.05, 1.08, 1.14) + vec3(0.04, 0.07, 0.12), approach * 0.55);
    col = mix(col, col * vec3(0.82, 0.58, 1.12), recede * 0.48);
  } else {
    col = mix(col, vec3(1.0, 0.94, 0.78), smoothstep(0.14, 0.0, u) * 0.24);
    col = mix(col, mix(col, vec3(1.0, 0.92, 0.70), 0.28), approach * 0.40);
    col = mix(col, col * vec3(1.10, 0.38, 0.22), recede * 0.58);
  }

  float innerRim = exp(-(r - inR) / (0.30 * rs));
  float heat = 0.08 + 0.42 * pow(1.0 - u, 2.15) + 0.30 * innerRim;
  float textureGain = 0.12 + 0.58 * billow + 0.78 * vein * (0.35 + 0.65 * billow) + 0.30 * streaks;
  float emission = heat * boost * textureGain * height;
  vec3 rgb = col * emission * (0.92 + 0.42 * uBloom);
  float alpha = clamp(radialEnv * height * (0.10 + 0.82 * billow + 0.30 * vein), 0.0, 0.94);
  return vec4(rgb, alpha);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec3 rd = normalize(uCamBasis * vec3(ndc.x * aspect * uTanHalfFov, ndc.y * uTanHalfFov, 1.0));

  float rs = max(uMass, 0.35);
  float photonR = 1.5 * rs;
  float outR = 11.4 * rs;

  vec3 p = uCamPos;
  vec3 v = rd;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);

  vec3 accum = vec3(0.0);
  float trans = 1.0;
  float minR = 1000000.0;
  bool captured = false;

  for (int i = 0; i < MAX_STEPS; i++) {
    float r2 = dot(p, p);
    float r = sqrt(r2);
    minR = min(minR, r);

    if (r < rs * 1.012) {
      captured = true;
      break;
    }
    if (r > 36.0 && dot(p, v) > 0.0) {
      break;
    }

    float dt = clamp(0.070 * (r - 0.75 * rs), 0.024, 0.42);
    if (r < photonR + 0.70 * rs) {
      dt = min(dt, 0.028 + 0.038 * max(r - rs, 0.0));
    }
    if (abs(p.y) < 0.70 * rs && r < outR * 1.18 && r > rs * 2.2) {
      dt = min(dt, 0.026 + 0.018 * abs(p.y) / max(rs, 0.001));
    }

    vec3 a = (-1.5 * rs * h2 / max(r2 * r2 * r, 0.0001)) * p;
    vec3 pNew = p + v * dt + 0.5 * a * dt * dt;
    float rn2 = dot(pNew, pNew);
    float rn = sqrt(max(rn2, 0.000001));
    vec3 an = (-1.5 * rs * h2 / max(rn2 * rn2 * rn, 0.0001)) * pNew;
    vec3 vNew = v + 0.5 * (a + an) * dt;
    vec3 mid = mix(p, pNew, 0.5);
    float rm = length(mid);

    if (rm > rs * 2.35 && rm < outR * 1.16 && abs(mid.y) < 0.55 * rs) {
      vec4 s = sampleDisk(mid, normalize(mix(v, vNew, 0.5)), rs);
      if (s.a > 0.002) {
        accum += trans * s.rgb * dt * 9.2;
        trans *= exp(-s.a * dt * 6.4);
      }
    }

    p = pNew;
    v = vNew;

    if (rn < rs * 1.012) {
      minR = min(minR, rn);
      captured = true;
      break;
    }
    if (trans < 0.025) break;
  }

  vec3 bg = captured ? vec3(0.0) : sky(normalize(v));
  vec3 col = accum + trans * bg;

  float impact = sqrt(h2);
  float criticalB = 2.598076 * rs;
  float ringWidth = max(0.024 * rs, 0.010);
  float ringCore = exp(-abs(impact - criticalB) / ringWidth);
  float ringHalo = exp(-max(impact - criticalB, 0.0) / (0.16 * rs + 0.02));
  ringHalo *= smoothstep(criticalB - 0.04 * rs, criticalB + 0.02 * rs, impact);
  float photonGlow = exp(-abs(minR - photonR) / (0.10 * rs + 0.02));
  vec3 rc = ringTint();
  col += trans * rc * (ringCore * 2.05 + ringHalo * 0.24 + photonGlow * 0.42) * (0.78 + 0.28 * uBloom);

  if (captured) {
    col = accum * 0.35 + rc * ringCore * 1.55;
  }

  col *= uExposure;
  col = acesFilm(col);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

const api = { VERTEX_SHADER, FRAGMENT_SHADER };

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaShaders = api;
}
