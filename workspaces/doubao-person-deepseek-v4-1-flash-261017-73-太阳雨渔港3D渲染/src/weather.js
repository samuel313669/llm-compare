// 太阳雨天气：暖金色雨丝（斜落、阵风更斜、疏密随时间起伏）、地面/水面雨点涟漪、
// 远海淡雾、缓慢流动的云影
import * as THREE from 'three';
import { SUN_DIR, LAYER_MAIN_ONLY, TIMELINE } from './config.js';
import { srgbVec, mulberry32 } from './utils.js';
import { rainIntensity, gustGlobal, sunFactor, cloudCover } from './timeline.js';
import { WATER_POLY } from './water.js';

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const rainVert = /* glsl */`
uniform float uTime, uIntensity, uGust, uSun;
uniform vec2 uWind;
attribute vec4 aSeed;
attribute vec3 aParam;
varying vec2 vUv;
varying float vAlpha;
varying float vTip;
void main() {
  vUv = uv;
  const float E = 13.5;
  const float H = 13.0;
  float dens = 0.20 + 0.80 * uIntensity;
  float active = step(aSeed.w, dens);
  float fall = aParam.x;
  float y = mod(aSeed.y * H - uTime * fall, H);
  vec2 windV = uWind * (1.5 + 10.0 * uGust);
  vec2 xz = mod(aSeed.xz * 2.0 * E + windV * uTime, 2.0 * E) - E;
  vec3 center = vec3(xz.x - 0.5, y - 0.4, xz.y - 1.2);
  vec3 dir = normalize(vec3(windV.x, -fall, windV.y));
  vec4 mv = viewMatrix * vec4(center, 1.0);
  vec3 dv = normalize((viewMatrix * vec4(dir, 0.0)).xyz);
  vec3 sv = normalize(cross(dv, vec3(0.0, 0.0, 1.0)) + vec3(1e-4, 0.0, 0.0));
  float len = aParam.y * (0.85 + 0.35 * uIntensity + 0.35 * uGust);
  float width = aParam.z;
  float dist = length(mv.xyz);
  float nearFade = smoothstep(0.5, 2.4, dist);
  mv.xyz += sv * ((uv.x - 0.5) * width * active) + dv * ((uv.y - 0.3) * len * active);
  vAlpha = active * nearFade * (0.42 + 0.58 * uIntensity) * (0.55 + 0.45 * uSun);
  vTip = 0.5 + 0.5 * sin(aSeed.y * 91.7 + aSeed.x * 37.3);
  gl_Position = projectionMatrix * mv;
  if (active < 0.5 || mv.z > -0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const rainFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
varying float vAlpha;
varying float vTip;
uniform vec3 uWarm, uWhite, uGold;
void main() {
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  across = smoothstep(0.0, 0.62, across);
  float along = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.20, 1.0, vUv.y));
  float head = pow(1.0 - clamp(vUv.y, 0.0, 1.0), 2.2);
  float a = across * along * (0.42 + 0.58 * head) * vAlpha;
  if (a < 0.012) discard;
  vec3 col = mix(uWarm, uWhite, 0.30 + 0.30 * (1.0 - vUv.y));
  col = mix(col, uGold, 0.45 * head * vTip);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.9));
}
`;

const splashVert = /* glsl */`
uniform float uTime, uIntensity;
attribute vec3 aPos;
attribute vec4 aSeed;   // phase, rate, size, rank
varying vec2 vUv;
varying float vPh;
varying float vActive;
void main() {
  vUv = uv;
  float dens = 0.30 + 0.70 * uIntensity;
  float active = step(aSeed.w, dens);
  float ph = fract(uTime * aSeed.y + aSeed.x);
  float r = aSeed.z * (0.20 + 0.95 * ph) * active;
  vec3 wp = aPos + vec3(position.x * 2.0 * r, 0.0, position.y * 2.0 * r);
  vPh = ph; vActive = active;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;
const splashFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
varying float vPh;
varying float vActive;
uniform float uOpacity;
uniform vec3 uColor;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float r0 = 0.16 + 0.80 * vPh;
  float ring = smoothstep(0.16, 0.0, abs(d - r0));
  float inner = smoothstep(0.11, 0.0, abs(d - r0 * 0.50)) * step(0.22, vPh) * 0.5;
  float fade = 1.0 - smoothstep(0.55, 0.98, vPh);
  float a = (ring + inner) * fade * vActive * uOpacity;
  if (a < 0.012) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

const shadowVert = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const shadowFrag = /* glsl */`
precision highp float;
varying vec3 vWorld;
uniform float uTime, uCover;
uniform vec3 uColor;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 5.1; a *= 0.5; } return v; }
void main() {
  vec2 p = vWorld.xz;
  vec2 drift = vec2(uTime * 0.30, uTime * 0.17);
  float n = fbm(p * 0.15 + drift * 0.30 + 3.0) * 0.68 + fbm(p * 0.36 + drift * 0.52 - 1.7) * 0.32;
  float blob = smoothstep(0.40, 0.68, n + 0.16 * uCover);
  float a = blob * (0.030 + 0.105 * uCover);
  // 低机位（相机在云影平面上方以下）淡出，避免遮挡天空
  a *= smoothstep(3.05, 4.4, cameraPosition.y);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

export function createWeather(scene) {
  const group = new THREE.Group();
  group.name = 'weather';
  const rnd = mulberry32(9091);

  // ---------- 雨丝 ----------
  const rainN = 3400;
  const base = new THREE.PlaneGeometry(1, 1);
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.index = base.index;
  rainGeo.setAttribute('position', base.attributes.position);
  rainGeo.setAttribute('uv', base.attributes.uv);
  const seed = new Float32Array(rainN * 4);
  const param = new Float32Array(rainN * 3);
  for (let i = 0; i < rainN; i++) {
    seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd();
    param[i * 3] = 9.0 + rnd() * 5.5;       // 下落速度
    param[i * 3 + 1] = 0.75 + rnd() * 0.85; // 长度
    param[i * 3 + 2] = 0.050 + rnd() * 0.035; // 宽度
  }
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  rainGeo.setAttribute('aParam', new THREE.InstancedBufferAttribute(param, 3));
  rainGeo.instanceCount = rainN;
  const windDir = new THREE.Vector2(TIMELINE.GUST_DIR[0], TIMELINE.GUST_DIR[2]).normalize();
  const rainUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.5 },
    uGust: { value: 0 },
    uSun: { value: 1 },
    uWind: { value: windDir },
    uWarm: { value: srgbVec('#ffe2a8') },
    uGold: { value: srgbVec('#fff3c8') },
    uWhite: { value: srgbVec('#fffdf4') },
  };
  const rain = new THREE.Mesh(rainGeo, new THREE.ShaderMaterial({
    uniforms: rainUniforms, vertexShader: rainVert, fragmentShader: rainFrag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  rain.layers.set(LAYER_MAIN_ONLY);
  rain.renderOrder = 12;
  rain.frustumCulled = false;
  group.add(rain);

  // ---------- 雨点涟漪（地面 + 水面） ----------
  function makeSplashes(count, sampler, opacity, yOff) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    const pos = new Float32Array(count * 3);
    const sd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [x, z, y] = sampler(i);
      pos[i * 3] = x; pos[i * 3 + 1] = y + yOff; pos[i * 3 + 2] = z;
      sd[i * 4] = rnd(); sd[i * 4 + 1] = 0.75 + rnd() * 0.75; sd[i * 4 + 2] = 0.10 + rnd() * 0.13; sd[i * 4 + 3] = rnd();
    }
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4));
    g.instanceCount = count;
    const uniforms = {
      uTime: { value: 0 }, uIntensity: { value: 0.5 },
      uOpacity: { value: opacity }, uColor: { value: srgbVec('#f7fdf8') },
    };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms, vertexShader: splashVert, fragmentShader: splashFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.layers.set(LAYER_MAIN_ONLY);
    m.renderOrder = 11;
    m.frustumCulled = false;
    group.add(m);
    return { mesh: m, uniforms };
  }
  // 码头地面（L 形区域）
  const pierSplash = makeSplashes(110, () => {
    for (let k = 0; k < 8; k++) {
      const x = -9.6 + rnd() * 19.2, z = -0.2 + rnd() * 10.0;
      const inFront = z >= 5.15 && z <= 9.85 && x >= -9.85 && x <= 9.85;
      const inArm = x >= -9.85 && x <= -5.15 && z >= -4.0 && z <= 5.15;
      if (inFront || inArm) return [x, z, 1.7];
    }
    return [-1.5, 7.6, 1.7];
  }, 0.50, 0.014);
  // 港湾水面
  const waterSplash = makeSplashes(150, () => {
    for (let k = 0; k < 10; k++) {
      const x = -9.6 + rnd() * 19.4, z = -9.6 + rnd() * 14.4;
      if (pointInPoly(x, z, WATER_POLY)) return [x, z, 0.02];
    }
    return [0.5, 1.5, 0.02];
  }, 0.42, 0.0);

  // ---------- 远海淡雾 ----------
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 256; mistCanvas.height = 96;
  {
    const g = mistCanvas.getContext('2d');
    const gr = g.createRadialGradient(128, 48, 4, 128, 48, 126);
    gr.addColorStop(0, 'rgba(244,252,248,0.85)');
    gr.addColorStop(0.45, 'rgba(236,249,246,0.42)');
    gr.addColorStop(1, 'rgba(230,246,244,0)');
    g.save();
    g.translate(128, 48); g.scale(1.0, 0.38); g.translate(-128, -48);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 96);
    g.restore();
  }
  const mistTex = new THREE.CanvasTexture(mistCanvas);
  mistTex.colorSpace = THREE.SRGBColorSpace;
  const mists = [];
  const mistDefs = [
    [-6.8, 0.95, -11.4, 9.5, 2.6, 0.22, 0.0],
    [0.6, 0.80, -11.8, 12.0, 2.4, 0.20, 1.7],
    [6.8, 0.90, -11.1, 8.0, 2.2, 0.18, 3.1],
    [-1.6, 0.42, -10.5, 7.5, 1.3, 0.20, 4.4],
    [-8.8, 0.55, -9.8, 5.0, 1.5, 0.14, 5.2],
  ];
  for (const [x, y, z, sx, sy, op, ph] of mistDefs) {
    const mat = new THREE.SpriteMaterial({ map: mistTex, color: 0xffffff, transparent: true, opacity: op, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(sx, sy, 1);
    sp.layers.set(LAYER_MAIN_ONLY);
    sp.renderOrder = 2;
    sp.userData = { x, y, z, sx, sy, op, ph };
    scene.add(sp);
    mists.push(sp);
  }

  // ---------- 云影（缓慢流动的柔和暗斑） ----------
  const shadowUniforms = { uTime: { value: 0 }, uCover: { value: 0 }, uColor: { value: new THREE.Color(0.07, 0.22, 0.28) } };
  const shadowGeo = new THREE.PlaneGeometry(20.4, 20.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, new THREE.ShaderMaterial({
    uniforms: shadowUniforms, vertexShader: shadowVert, fragmentShader: shadowFrag,
    transparent: true, depthWrite: false,
  }));
  shadow.position.set(0, 3.35, 0);
  shadow.layers.set(LAYER_MAIN_ONLY);
  shadow.renderOrder = 14;
  group.add(shadow);

  scene.add(group);

  return {
    group, rain, rainUniforms, pierSplash, waterSplash, mists, shadow, shadowUniforms,
    update(t, camera) {
      const ri = rainIntensity(t);
      const gust = gustGlobal(t);
      const sun = sunFactor(t);
      const cover = cloudCover(t);
      rainUniforms.uTime.value = t;
      rainUniforms.uIntensity.value = ri;
      rainUniforms.uGust.value = gust;
      rainUniforms.uSun.value = sun;
      pierSplash.uniforms.uTime.value = t;
      pierSplash.uniforms.uIntensity.value = ri;
      waterSplash.uniforms.uTime.value = t;
      waterSplash.uniforms.uIntensity.value = ri;
      shadowUniforms.uTime.value = t;
      shadowUniforms.uCover.value = cover;
      for (const sp of mists) {
        const d = sp.userData;
        sp.position.x = d.x + Math.sin(t * 0.055 + d.ph) * 1.6;
        sp.position.y = d.y + Math.sin(t * 0.13 + d.ph * 2.0) * 0.12;
        sp.material.opacity = d.op * (0.78 + 0.22 * Math.sin(t * 0.09 + d.ph));
        sp.scale.set(d.sx * (1 + 0.06 * Math.sin(t * 0.07 + d.ph)), d.sy, 1);
      }
    },
  };
}