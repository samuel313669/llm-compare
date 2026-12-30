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

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 starField(vec3 dir) {
  float lon = atan(dir.z, dir.x);
  float lat = asin(clamp(dir.y, -1.0, 1.0));
  vec2 uv = vec2(lon / 6.28318530718, lat / 3.14159265359) * vec2(280.0, 140.0);
  vec2 cell = floor(uv);
  vec2 f = fract(uv) - 0.5;
  float rnd = hash21(cell);
  vec2 offs = (vec2(hash21(cell + 17.0), hash21(cell + 53.0)) - 0.5) * 0.72;
  float d = length(f - offs);
  float star = smoothstep(0.09, 0.0, d) * step(0.90, rnd);
  vec3 tint = mix(vec3(1.0, 0.78, 0.55), vec3(0.70, 0.84, 1.0), hash21(cell + 9.0));
  return tint * star * (0.45 + 1.4 * hash21(cell + 21.0));
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec3 rd = normalize(uCamBasis * vec3(ndc.x * aspect * uTanHalfFov, ndc.y * uTanHalfFov, 1.0));
  vec3 col = vec3(0.004, 0.006, 0.014) + starField(rd);
  float pulse = 0.5 + 0.5 * sin(uTime * 0.4);
  col += vec3(0.01, 0.008, 0.004) * pulse * (1.0 - length(ndc) * 0.35);
  col += 0.0001 * length(uCamPos);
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
