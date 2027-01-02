import * as THREE from 'three';

export const voxelVertex = /* glsl */ `
attribute float ao;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vAo;
void main() {
  vColor = color;
  vAo = ao;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const voxelFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vAo;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uBounceColor;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uCloud;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorld);
  vec3 L = normalize(uSunDir);
  float wrap = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
  float sky = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float bounce = clamp(-N.y * 0.35 + 0.25, 0.0, 1.0);
  vec3 albedo = vColor;
  float cloud = noise(vWorld.xz * 0.012 + vec2(uTime * 0.012, uTime * 0.004));
  float cloudShadow = mix(1.0, 0.78, smoothstep(0.58, 0.78, cloud) * uCloud);
  vec3 lit = albedo * (
    uSunColor * wrap * cloudShadow * 1.15 +
    uSkyColor * (0.42 + 0.32 * sky) +
    uBounceColor * bounce * 0.4
  );
  lit *= mix(0.72, 1.0, vAo);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4) * clamp(N.y * 0.4 + 0.6, 0.0, 1.0);
  lit += vec3(0.72, 0.88, 1.0) * rim * 0.22;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  float wet = smoothstep(0.55, 0.95, albedo.b) * (1.0 - albedo.r * 0.3);
  lit += vec3(1.0) * spec * (0.22 + wet * 0.4) * cloudShadow;
  float dist = length(uCamPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  lit = mix(lit, uFogColor, fog * 0.72);
  gl_FragColor = vec4(lit, 1.0);
}
`;

export const waterVertex = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
varying float vDepth;
uniform float uTime;
uniform float uWaveAmp;
uniform float uWaveSpeed;
uniform float uWaveDir;
uniform float uChop;
void main() {
  vUv = uv;
  vec3 p = position;
  float t = uTime * uWaveSpeed;
  float w1 = sin(p.x * 0.18 + p.z * 0.11 + t);
  float w2 = sin(p.x * 0.07 - p.z * 0.21 + t * 1.3);
  float waveFront = 0.0;
  if (uWaveAmp > 0.01) {
    float z = p.z;
    float phase = z * 0.22 - t * 1.6 + uWaveDir;
    waveFront = max(0.0, sin(phase)) * uWaveAmp * smoothstep(-40.0, 30.0, z);
  }
  p.y += (w1 * 0.045 + w2 * 0.03) * uChop + waveFront;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  float dx = cos(p.x * 0.18 + p.z * 0.11 + t) * 0.045 * uChop;
  float dz = cos(p.x * 0.07 - p.z * 0.21 + t * 1.3) * 0.03 * uChop;
  vNormal = normalize(mat3(modelMatrix) * vec3(-dx, 1.0, -dz));
  vDepth = uv.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const waterFragment = /* glsl */ `
precision highp float;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
varying float vDepth;
uniform vec3 uSunDir;
uniform vec3 uCamPos;
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform float uOpacity;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFlow;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorld);
  vec3 L = normalize(uSunDir);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  float depthMix = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(uShallow, uDeep, depthMix * 0.75 + 0.1);
  vec2 cuv = vWorld.xz * 0.35 + vec2(uTime * 0.08 * uFlow, -uTime * 0.05);
  float caustic = noise(cuv) * noise(cuv * 1.7 + 8.0);
  col += vec3(0.35, 0.55, 0.45) * pow(caustic, 2.0) * 0.35;
  vec3 skyRef = mix(vec3(0.75, 0.9, 1.0), vec3(0.35, 0.62, 0.95), clamp(reflect(-V, N).y, 0.0, 1.0));
  col = mix(col, skyRef, fres * 0.55);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 90.0);
  float spark = step(0.92, hash(floor(vWorld.xz * 6.0) + floor(uTime * 8.0)));
  col += vec3(1.0) * (spec * 0.85 + spark * spec * 1.4);
  float dist = length(uCamPos - vWorld);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog * 0.8);
  gl_FragColor = vec4(col, uOpacity);
}
`;

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const skyFragment = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 zenith = vec3(0.08, 0.32, 0.92);
  vec3 horizon = vec3(0.55, 0.80, 0.96);
  vec3 col = mix(horizon, zenith, pow(h, 0.65));
  vec2 cuv = d.xz / max(0.15, d.y + 0.25) * 1.4 + vec2(uTime * 0.008, 0.0);
  float n = noise(cuv * 1.6) * 0.55 + noise(cuv * 3.4) * 0.3 + noise(cuv * 7.0) * 0.15;
  float cloud = smoothstep(0.52, 0.72, n) * smoothstep(0.02, 0.18, d.y) * smoothstep(0.85, 0.35, d.y);
  vec3 cloudCol = mix(vec3(0.78, 0.86, 0.94), vec3(1.0), smoothstep(0.5, 0.85, n));
  col = mix(col, cloudCol, cloud * 0.92);
  float cirrus = noise(d.xz * 8.0 + uTime * 0.01) * smoothstep(0.45, 0.8, d.y);
  col += vec3(1.0) * cirrus * 0.08;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createVoxelMaterial(shared) {
  return new THREE.ShaderMaterial({
    vertexShader: voxelVertex,
    fragmentShader: voxelFragment,
    vertexColors: true,
    uniforms: shared,
  });
}

export function createWaterMaterial(shared, opts = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...shared,
      uShallow: { value: new THREE.Color(opts.shallow ?? 0x7aefe8) },
      uDeep: { value: new THREE.Color(opts.deep ?? 0x1f7ec8) },
      uOpacity: { value: opts.opacity ?? 0.72 },
      uWaveAmp: { value: opts.waveAmp ?? 0 },
      uWaveSpeed: { value: opts.waveSpeed ?? 1 },
      uWaveDir: { value: opts.waveDir ?? 0 },
      uChop: { value: opts.chop ?? 1 },
      uFlow: { value: opts.flow ?? 1 },
    },
  });
}

export function createSkyMaterial(timeUniform) {
  return new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: timeUniform },
  });
}

export function makeSharedUniforms() {
  return {
    uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(0xfff4dc) },
    uSkyColor: { value: new THREE.Color(0xb9dcff) },
    uBounceColor: { value: new THREE.Color(0x9fe8e0) },
    uCamPos: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uCloud: { value: 1 },
    uFogColor: { value: new THREE.Color(0xcfeaf8) },
    uFogNear: { value: 280 },
    uFogFar: { value: 760 },
  };
}
