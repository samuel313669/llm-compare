export const voxelVert = /* glsl */ `
attribute vec3 color;
attribute float emissive;
attribute float metal;
attribute float ao;
attribute vec3 localPos;
varying vec3 vColor;
varying float vEmit;
varying float vMetal;
varying float vAo;
varying vec3 vNormalW;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vColor = color;
  vEmit = emissive;
  vMetal = metal;
  vAo = ao;
  vLocal = localPos;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 mv = viewMatrix * world;
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const voxelFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vEmit;
varying float vMetal;
varying float vAo;
varying vec3 vNormalW;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vView;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGnd;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uInterior;
uniform float uFlash;
uniform vec3 uFlashPos;
uniform vec3 uFlashColor;
uniform float uShieldGlow;
uniform float uThrust;

float gridLine(vec3 lp, vec3 n) {
  vec3 fw = abs(fract(lp) - 0.5);
  vec3 an = abs(n);
  float e;
  if (an.x > 0.5) e = max(fw.y, fw.z);
  else if (an.y > 0.5) e = max(fw.x, fw.z);
  else e = max(fw.x, fw.y);
  return smoothstep(0.43, 0.495, e);
}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(uCamPos - vWorld);
  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N, L), 0.0);
  float wrap = max(dot(N, L) * 0.5 + 0.5, 0.0);
  vec3 hemi = mix(uAmbGnd, uAmbSky, N.y * 0.5 + 0.5);
  float line = gridLine(vLocal, N);
  vec3 albedo = vColor * mix(1.0, 0.70, line);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(18.0, 90.0, vMetal)) * vMetal;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 lit = albedo * (hemi * 0.55 + uSunColor * (ndl * 0.95 + wrap * 0.18));
  lit += uSunColor * spec * 0.55;
  lit += albedo * rim * 0.12;
  lit *= mix(0.55, 1.0, vAo);

  float fd = length(vWorld - uFlashPos);
  float flash = uFlash * exp(-fd * 0.012);
  lit += uFlashColor * flash * (0.35 + ndl);

  lit += albedo * uShieldGlow * 0.18;
  lit *= mix(1.0, 0.72, uInterior);
  lit += albedo * uInterior * 0.22;

  vec3 emit = vColor * vEmit * (0.95 + 0.18 * sin(uTime * 3.0 + vLocal.z * 0.08));
  emit += vColor * vEmit * uThrust * 0.22;
  vec3 col = mix(lit, emit + lit * 0.12, clamp(vEmit, 0.0, 1.0));
  float fog = smoothstep(2200.0, 7000.0, length(vView));
  col = mix(col, vec3(0.01, 0.014, 0.028), fog * 0.55);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const glassFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vEmit;
varying vec3 vNormalW;
varying vec3 vWorld;
varying vec3 vLocal;
uniform vec3 uCamPos;
uniform float uTime;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(uCamPos - vWorld);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  vec3 col = vColor * (0.25 + fres * 0.9) + vec3(0.4, 0.8, 1.0) * vEmit;
  float a = 0.12 + fres * 0.38;
  gl_FragColor = vec4(col, a);
}
`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const skyFrag = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y * 0.5 + 0.5;
  vec3 col = mix(vec3(0.006, 0.008, 0.018), vec3(0.016, 0.024, 0.048), h);
  float neb = pow(max(0.0, sin(d.x * 2.4 + d.z * 1.7) * cos(d.y * 3.1 + 1.2)), 3.0);
  col += vec3(0.10, 0.04, 0.14) * neb * 0.45;
  col += vec3(0.03, 0.08, 0.13) * pow(max(0.0, sin(d.z * 1.3 - d.x)), 4.0);
  vec3 sun = normalize(vec3(-0.55, 0.28, 0.35));
  float sd = max(dot(d, sun), 0.0);
  col += vec3(1.0, 0.78, 0.48) * pow(sd, 180.0) * 1.4;
  col += vec3(1.0, 0.62, 0.32) * pow(sd, 12.0) * 0.08;
  vec3 cell = floor(d * 420.0);
  float h1 = hash(cell);
  float stars = smoothstep(0.9972, 0.9994, h1);
  vec3 cell2 = floor(d * 210.0 + 9.0);
  float stars2 = smoothstep(0.994, 0.998, hash(cell2));
  col += vec3(0.85, 0.9, 1.0) * stars * (0.55 + 0.45 * hash(d * 40.0));
  col += vec3(1.0, 0.85, 0.7) * stars2 * 0.28;
  float planet = smoothstep(0.08, 0.0, length(d.xy * vec2(1.0, 1.3) - vec2(-0.42, -0.18)));
  col = mix(col, vec3(0.18, 0.22, 0.28), planet * 0.0);
  float limb = smoothstep(0.22, 0.02, length(d - normalize(vec3(-0.7, -0.15, 0.4))));
  col += vec3(0.15, 0.22, 0.30) * limb * 0.35;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const shieldVert = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying vec3 vP;
void main() {
  vP = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const shieldFrag = /* glsl */ `
precision highp float;
varying vec3 vN;
varying vec3 vW;
varying vec3 vP;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uOpen;
uniform vec3 uColor;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float fres = pow(1.0 - abs(dot(N, V)), 2.4);
  float bands = 0.5 + 0.5 * sin(vP.y * 0.18 + uTime * 2.4);
  float hex = 0.5 + 0.5 * sin((vP.x + vP.z) * 0.22 - uTime * 1.6);
  float wave = smoothstep(0.0, 0.25, uOpen) * (1.0 - smoothstep(0.7, 1.0, abs(fract(uTime * 0.35) - 0.5) * 2.0));
  float a = (0.03 + fres * 0.42 + bands * 0.06 + hex * 0.04) * uOpen;
  vec3 col = uColor * (0.45 + fres * 1.3 + wave * 0.4);
  gl_FragColor = vec4(col, a);
}
`;

export const plumeVert = /* glsl */ `
varying vec2 vUv;
varying float vY;
void main() {
  vUv = uv;
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const plumeFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying float vY;
uniform float uTime;
uniform float uBoost;
uniform vec3 uColor;
void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  float x = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 6.0) * (1.0 - y);
  float sheath = exp(-x * x * 2.2) * (1.0 - y * 0.85);
  float flicker = 0.85 + 0.15 * sin(uTime * 18.0 + y * 20.0);
  float boost = 1.0 + uBoost * 0.9;
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.8), core) * (sheath * 0.7 + core * 1.6) * flicker * boost;
  float a = (sheath * 0.35 + core * 0.8) * (1.0 - y) * (0.75 + uBoost * 0.25);
  gl_FragColor = vec4(col, a);
}
`;

export const beamFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uPower;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 18.0);
  float glow = exp(-x * x * 3.5);
  float flow = 0.7 + 0.3 * sin(vUv.y * 40.0 - uTime * 22.0);
  vec3 col = vec3(1.0, 0.92, 0.7) * core * 2.2 + vec3(1.0, 0.55, 0.18) * glow * 0.9;
  col *= flow * uPower;
  float a = (core * 0.95 + glow * 0.35) * uPower;
  gl_FragColor = vec4(col, a);
}
`;
