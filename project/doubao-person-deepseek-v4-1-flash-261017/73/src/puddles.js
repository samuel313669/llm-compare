// 码头低洼处的小水洼：独立平面反射（镜面 y≈1.7）+ 雨滴涟漪 + 有机轮廓
import * as THREE from 'three';
import { PAL, LAYER_MAIN_ONLY } from './config.js';
import { srgbVec } from './utils.js';
import { ReflectionPass } from './post.js';

const puddleVert = /* glsl */`
uniform mat4 uTexMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vRefl = uTexMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const puddleFrag = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec4 vRefl;
varying vec2 vUv;
uniform sampler2D tRefl;
uniform float uTime, uRain, uSun, uCover, uHasRefl, uDebug;
uniform vec2 uSize;
uniform float uSeed;
uniform vec3 uWet, uRim, uWhite, uCam;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 7.3; a *= 0.5; } return v; }

// 雨点同心涟漪（返回 x: 外环, y: 内环）
vec2 ripples(vec2 p, float t) {
  vec2 id = floor(p); vec2 f = fract(p) - 0.5;
  float h = hash21(id + uSeed * 17.3);
  float ph = fract(t * (0.55 + 0.35 * h) + h * 9.1);
  vec2 c = (vec2(hash21(id + 2.3), hash21(id + 5.1)) - 0.5) * 0.42;
  float d = length(f - c);
  float r = ph * 0.44;
  float ring = smoothstep(0.055, 0.0, abs(d - r)) * (1.0 - smoothstep(0.55, 1.0, ph));
  float r2 = max(ph - 0.10, 0.0) * 0.44;
  float ring2 = smoothstep(0.045, 0.0, abs(d - r2)) * step(0.10, ph) * (1.0 - smoothstep(0.55, 1.0, ph)) * 0.55;
  float gate = step(0.42, h) * (0.45 + 0.55 * uRain);
  return vec2(ring, ring2) * gate;
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;           // 米制局部坐标
  float t = uTime;
  // 有机轮廓（不规则水洼）
  vec2 q = p * vec2(1.0, 1.28) + vec2(uSeed * 3.7, uSeed * 1.3);
  float edgeN = fbm(q * 1.35 + 1.7) * 0.36 + 0.08 * sin(p.x * 4.2 + uSeed * 2.0);
  float rad = length(q * 0.62) / 0.5;      // 0 中心 → 1 边界附近
  float sdf = 0.50 - rad - edgeN + 0.36;   // >0 在水洼内
  float mask = smoothstep(0.0, 0.05, sdf);
  if (mask < 0.01) discard;

  float t_in = clamp(sdf / 0.30, 0.0, 1.0); // 中心 1 → 边缘 0

  // 风/雨的细纹扰动
  float w1 = sin(p.x * 5.1 + p.y * 3.8 + t * 1.15 + uSeed);
  float w2 = sin(p.x * 8.7 - p.y * 6.3 - t * 1.45 + uSeed * 2.0);
  vec2 rg = ripples(p * 3.1 + vec2(uSeed * 4.0, uSeed * 2.0), t);
  vec2 drop = vec2(0.0);
  // 局部坐标下的扰动向量（驱动倒影波纹）
  vec2 wig = vec2(w1 * 0.0035 + w2 * 0.0018, w2 * 0.0055 + w1 * 0.002);

  vec2 ruv = vRefl.xy / max(vRefl.w, 1e-4);
  vec3 refl = ruv.x > 0.001 && ruv.x < 0.999 && ruv.y > 0.001 && ruv.y < 0.999
    ? texture2D(tRefl, clamp(ruv + wig + rg.x * 0.004, 0.002, 0.998)).rgb
    : uWet;
  if (uDebug > 0.5) { gl_FragColor = vec4(refl, mask); return; }

  // 倒影略偏青、略暗，与干燥地面区分
  refl = mix(refl, refl * vec3(0.84, 0.95, 0.965), 0.42);
  refl *= 0.94 + 0.06 * uSun;
  vec3 V = normalize(uCam - vWorld);
  float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 1.6);
  float wetK = clamp(t_in * 1.15 + 0.15, 0.0, 1.0);
  vec3 col = mix(uWet * (0.82 + 0.18 * uSun), refl, 0.42 + 0.46 * wetK + 0.08 * fres);

  // 湿润边缘（较深的一圈，靠内一点泛亮）
  float rimDark = smoothstep(0.065, 0.0, sdf) * mask;
  col = mix(col, uRim, rimDark * 0.55);
  float rimLight = smoothstep(0.05, 0.0, abs(sdf - 0.085)) * mask;
  col = mix(col, uWhite, rimLight * 0.20 * (0.5 + 0.5 * uSun));

  // 涟漪高光
  float rp = rg.x + rg.y;
  col = mix(col, uWhite, rp * (0.52 - 0.12 * uCover));
  // 雨打水面的细碎白点
  float spit = step(0.985, hash21(floor(p * 34.0) + floor(t * 9.0))) * mask * (0.3 + 0.7 * uRain);
  col = mix(col, uWhite, spit * 0.55);

  // 细小太阳闪光
  vec3 H = normalize(V + normalize(vec3(0.528, 0.776, 0.363)));
  float spec = pow(max(H.y, 0.0), 120.0);
  col += vec3(1.0, 0.94, 0.78) * spec * 0.35 * (1.0 - 0.55 * uCover) * uSun;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), mask * 0.93);
}
`;

export function createPuddles(scene, pipeline) {
  const group = new THREE.Group();
  group.name = 'puddles';
  const planeY = 1.704;
  const reflection = new ReflectionPass(planeY, { scale: 0.45, maxW: 720 });
  if (pipeline) pipeline.addReflection(reflection);

  const wetCol = srgbVec('#7faeb0');
  const rimCol = srgbVec('#4d6f6d');
  const white = srgbVec('#f4fcf6');

  // 位置/尺寸（米）：x, z, w(横向), h(纵深), 旋转, seed
  const defs = [
    [-1.55, 7.05, 3.9, 2.5, 0.10, 0.13],
    [2.75, 8.45, 2.8, 1.75, -0.16, 0.41],
    [-4.35, 8.75, 2.4, 1.5, 0.22, 0.67],
    [-7.15, 3.55, 1.9, 2.9, 0.06, 0.29],
    [6.2, 6.75, 2.1, 1.35, -0.10, 0.83],
  ];
  const mats = [];
  defs.forEach(([x, z, w, h, rot, seed], i) => {
    const geo = new THREE.PlaneGeometry(w, h);
    geo.rotateX(-Math.PI / 2);
    const uniforms = {
      tRefl: { value: reflection.rt.texture },
      uTexMatrix: { value: reflection.texMatrix },
      uTime: { value: 0 },
      uRain: { value: 0.5 },
      uSun: { value: 1 },
      uCover: { value: 0 },
      uHasRefl: { value: pipeline ? 1 : 0 },
      uDebug: { value: 0 },
      uSize: { value: new THREE.Vector2(w, h) },
      uSeed: { value: seed },
      uWet: { value: wetCol },
      uRim: { value: rimCol },
      uWhite: { value: white },
      uCam: { value: new THREE.Vector3() },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: puddleVert, fragmentShader: puddleFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, planeY, z);
    m.rotation.y = rot;
    m.layers.set(LAYER_MAIN_ONLY);
    m.renderOrder = 3;
    group.add(m);
    mats.push({ mat, uniforms });
  });
  scene.add(group);

  return {
    group, reflection, meshes: mats.map((m) => m.mat),
    update(t, camera, env = {}) {
      for (const { uniforms } of mats) {
        uniforms.uTime.value = t;
        uniforms.uRain.value = env.rain ?? 0.5;
        uniforms.uSun.value = env.sun ?? 1;
        uniforms.uCover.value = env.cover ?? 0;
        if (camera) uniforms.uCam.value.copy(camera.position);
      }
    },
  };
}