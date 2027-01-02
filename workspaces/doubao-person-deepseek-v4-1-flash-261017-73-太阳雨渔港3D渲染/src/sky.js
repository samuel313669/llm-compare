import * as THREE from 'three';
import { PAL, SUN_DIR, LAYER_DECOR, LAYER_MAIN_ONLY } from './config.js';
import { srgbVec } from './utils.js';
import { cloudCover, rainbowOpacity, sunFactor } from './timeline.js';

const skyVert = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const skyFrag = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform float uTime;
uniform float uCover;
uniform vec3 uSunDir;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uWarm;
uniform vec3 uSunColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(clamp(h * 1.08 + 0.03, 0.0, 1.0), 0.62));
  float sd = max(dot(d, uSunDir), 0.0);
  // 太阳周围暖色天光
  col = mix(col, uWarm, pow(sd, 4.0) * 0.42);
  col += uSunColor * (pow(sd, 160.0) * 0.42 + pow(sd, 1400.0) * 1.15);
  // 高调日晕
  col += uWarm * 0.10 * pow(sd, 2.5);

  // 薄云：投影在穹顶上缓慢漂移
  float ch = max(d.y, 0.04);
  vec2 cuv = d.xz / (ch + 0.20) * 1.05 + vec2(uTime * 0.011, uTime * 0.006);
  float c1 = fbm(cuv * 1.15 + vec2(3.2, 1.4));
  float c2 = fbm(cuv * 2.9 - vec2(11.0 + uTime * 0.02, 4.0));
  float cloud = smoothstep(0.50, 0.80, c1 * 0.74 + c2 * 0.34);
  float fade = smoothstep(0.015, 0.24, d.y);
  cloud *= fade;
  vec3 cloudCol = mix(vec3(1.0, 1.0, 0.985), vec3(1.0, 0.965, 0.86), 0.45 * pow(sd, 2.0));
  // 云边受光
  float rim = smoothstep(0.50, 0.62, c1 * 0.74 + c2 * 0.34) * (1.0 - smoothstep(0.62, 0.8, c1 * 0.74 + c2 * 0.34));
  col = mix(col, cloudCol, cloud * (0.66 - 0.18 * uCover));
  col += vec3(1.0, 0.97, 0.9) * rim * 0.08 * fade;

  // 云遮日：整体略暗略偏冷
  col *= 1.0 - 0.10 * uCover;
  col = mix(col, vec3(0.80, 0.89, 0.93), 0.16 * uCover);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const rainbowVert = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const rainbowFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uOpacity;
void main() {
  // uv.x 沿弧线，uv.y 0..1 为内→外
  float t = vUv.y;
  vec3 c = vec3(0.0);
  c = mix(vec3(0.55, 0.72, 1.0), vec3(0.55, 0.9, 0.82), smoothstep(0.0, 0.3, t));
  c = mix(c, vec3(0.72, 0.95, 0.62), smoothstep(0.3, 0.5, t));
  c = mix(c, vec3(1.0, 0.95, 0.58), smoothstep(0.5, 0.68, t));
  c = mix(c, vec3(1.0, 0.72, 0.52), smoothstep(0.68, 0.86, t));
  c = mix(c, vec3(1.0, 0.58, 0.58), smoothstep(0.86, 1.0, t));
  float band = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.88, 1.0, t));
  float along = pow(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159), 0.55);
  float a = uOpacity * band * along;
  gl_FragColor = vec4(c, a);
}
`;

export function createSky(scene) {
  // 天穹
  const uniforms = {
    uTime: { value: 0 },
    uCover: { value: 0 },
    uSunDir: { value: new THREE.Vector3(...SUN_DIR).normalize() },
    uTop: { value: srgbVec(PAL.skyTop) },
    uHorizon: { value: srgbVec(PAL.skyHorizon) },
    uWarm: { value: srgbVec('#fff0c8') },
    uSunColor: { value: srgbVec('#fff6dc') },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(190, 48, 28),
    new THREE.ShaderMaterial({
      uniforms, vertexShader: skyVert, fragmentShader: skyFrag,
      side: THREE.BackSide, depthWrite: false, fog: false,
    })
  );
  dome.layers.set(LAYER_DECOR);
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  scene.add(dome);

  // 淡彩虹：位于后侧水面之上
  const arcGeo = new THREE.PlaneGeometry(1, 1, 64, 2);
  {
    const pos = arcGeo.attributes.position;
    const uv = arcGeo.attributes.uv;
    const R = 15.5;
    const cx = -1.6, cy = 0.2, cz = -12.0;
    for (let i = 0; i < pos.count; i++) {
      const a = uv.getX(i);      // 0..1 沿弧
      const b = uv.getY(i);      // 0..1 内→外
      const ang = Math.PI * (0.10 + 0.80 * a);
      const r = R * (0.86 + 0.14 * b);
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      pos.setXYZ(i, x, y, cz + (b - 0.5) * 1.6 + (a - 0.5) * 2.0);
    }
    pos.needsUpdate = true;
    arcGeo.computeVertexNormals();
  }
  const rainbowUniforms = { uOpacity: { value: 0 } };
  const rainbow = new THREE.Mesh(arcGeo, new THREE.ShaderMaterial({
    uniforms: rainbowUniforms, vertexShader: rainbowVert, fragmentShader: rainbowFrag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  rainbow.layers.set(LAYER_MAIN_ONLY);
  rainbow.renderOrder = 1;
  rainbow.frustumCulled = false;
  scene.add(rainbow);

  // 光照
  const hemi = new THREE.HemisphereLight(0xeaffff, 0x9edbd4, 0.88);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xeffbfa, 0.18);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff7e8, 2.45);
  sun.position.set(SUN_DIR[0] * 34, SUN_DIR[1] * 34 + 0.5, SUN_DIR[2] * 34);
  sun.target.position.set(0, 0.5, 0);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 75;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const baseSun = sun.intensity;
  const baseHemi = hemi.intensity;

  return {
    dome, uniforms, rainbow, rainbowUniforms, hemi, sun, ambient,
    update(t) {
      const cover = cloudCover(t);
      uniforms.uTime.value = t;
      uniforms.uCover.value = cover;
      rainbowUniforms.uOpacity.value = rainbowOpacity(t);
      const sf = sunFactor(t);
      sun.intensity = baseSun * sf;
      hemi.intensity = baseHemi * (1 + 0.10 * cover);
    },
  };
}