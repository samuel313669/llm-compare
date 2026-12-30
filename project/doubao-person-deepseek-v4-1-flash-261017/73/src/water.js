// 港湾水体：半透明水体剖面、水下环境（海床/轮胎/锚链/海草/鱼群）、色块化倒影水面
import * as THREE from 'three';
import { BASE, LAYOUT, PAL, SUN_DIR, LAYER_MAIN_ONLY, TIMELINE } from './config.js';
import { toon, phong } from './materials.js';
import { texSeabed, repTex } from './textures.js';
import { mesh, boxM, cylM, sphM, shadow, mergeGeos, mat4, mulberry32, srgbVec, smoothstep, clamp, lerp, damp, fract } from './utils.js';
import { gustAt, cloudCover } from './timeline.js';
import { ReflectionPass } from './post.js';

export const WATER_POLY = [
  [-5, 5], [10, 5], [10, -5.0], [4.8, -5.0], [4.8, -10], [-10, -10],
  [-10, -4.2], [-8.6, -4.2], [-8.6, -9.1], [-6.4, -9.1], [-6.4, -4.2], [-5, -4.2],
];

function shapeFromPoly(poly) {
  const s = new THREE.Shape();
  poly.forEach(([x, z], i) => { if (i === 0) s.moveTo(x, -z); else s.lineTo(x, -z); });
  s.closePath();
  return s;
}

const waterVert = /* glsl */`
uniform mat4 uTexMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vRefl = uTexMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const waterFrag = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec4 vRefl;
uniform sampler2D tRefl;
uniform float uTime, uGustStart, uGustDur, uGustSpeed, uSparkle, uCover, uHasRefl, uDebug;
uniform vec2 uGustOrigin;
uniform vec2 uGustDir;
uniform vec3 uCamPos;
uniform vec3 uBase, uDeep, uLight, uWhite, uPalDark, uPalTeal, uPalLight, uPalWhite, uPalWarm;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }

float gustLocal(vec2 p) {
  float along = dot(p - uGustOrigin, uGustDir);
  float delay = max(along, 0.0) / uGustSpeed;
  float tau = uTime - uGustStart - delay;
  if (tau < 0.0 || tau > uGustDur) return 0.0;
  return smoothstep(0.0, 1.15, tau) * (1.0 - smoothstep(3.55, uGustDur, tau));
}

vec3 posterize(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float warm = c.r - c.b;
  vec3 q = mix(uPalDark, uPalTeal, smoothstep(0.30, 0.46, l));
  q = mix(q, uPalLight, smoothstep(0.60, 0.74, l));
  q = mix(q, uPalWhite, smoothstep(0.88, 0.97, l));
  q = mix(q, uPalWarm, smoothstep(0.09, 0.20, warm) * smoothstep(0.55, 0.72, l));
  return q;
}

float ringAt(vec2 p, float t) {
  vec2 id = floor(p); vec2 f = fract(p) - 0.5;
  float h = hash21(id);
  float ph = fract(t * (0.30 + 0.22 * h) + h * 13.7);
  vec2 c = (vec2(hash21(id + 1.7), hash21(id + 4.3)) - 0.5) * 0.36;
  float d = length(f - c);
  float r = ph * 0.42;
  float ring = smoothstep(0.05, 0.0, abs(d - r)) * (1.0 - smoothstep(0.6, 1.0, ph));
  return ring * step(0.5, h);
}

void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float g = gustLocal(p);

  // 叠加解析小波（低幅、缓慢）
  float w1 = sin(p.x * 1.25 + p.y * 0.95 + t * 0.85);
  float w2 = sin(p.x * 2.3 - p.y * 1.6 - t * 1.1 + 1.3);
  float w3 = sin(p.x * 0.55 + p.y * 0.62 + t * 0.42 + 0.7);
  float w4 = sin(p.x * 4.3 + p.y * 3.5 + t * 2.1) * (0.3 + 0.7 * g);

  // 基础水色：青绿 → 浅水蓝绿
  vec3 base = mix(uDeep, uBase, clamp(0.58 + 0.28 * w3 + 0.1 * w1, 0.0, 1.0));
  float lightPatch = smoothstep(0.58, 0.82, fbm(p * 0.5 + vec2(t * 0.045, -t * 0.02)));
  base = mix(base, uLight, lightPatch * 0.42);

  vec3 reflCol = base;
  float keep = 0.0;
  if (uDebug > 0.5) {
    vec2 duv = vRefl.xy / max(vRefl.w, 1e-4);
    gl_FragColor = vec4(clamp(texture2D(tRefl, clamp(duv, 0.002, 0.998)).rgb, 0.0, 1.0), 1.0);
    return;
  }
  if (uHasRefl > 0.5) {
    vec2 ruv = vRefl.xy / max(vRefl.w, 1e-4);
    vec2 cell = floor(p / 0.92);
    float ch = hash21(cell);
    vec2 dist = vec2(w1 * 0.008 + w2 * 0.004, w2 * 0.011 + w4 * 0.012 + g * 0.01);
    vec2 wob = vec2(sin(t * 0.55 + ch * 6.28), cos(t * 0.47 + ch * 4.1)) * 0.007;
    vec2 wuv = clamp(ruv + dist + wob, 0.003, 0.997);
    // 色块化采样：在较粗的网格上取样
    vec2 grid = vec2(200.0, 112.0);
    vec2 buv = (floor(wuv * grid) + 0.5) / grid;
    vec3 refl = texture2D(tRefl, buv).rgb;
    vec3 snapped = posterize(refl);
    reflCol = mix(mix(snapped, refl, 0.10), base, 0.22);
    // 碎裂与重组：fbm 阈值区域显示倒影，其余露出水色
    float frag = fbm(p * 0.85 + vec2(t * 0.10, -t * 0.065)) + 0.15 * sin(t * 0.65 + ch * 5.0) + 0.07 * w1;
    keep = smoothstep(0.46, 0.54, frag + 0.22);
    vec3 V = normalize(uCamPos - vWorld);
    float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 1.8);
    keep = clamp(keep * (0.55 + 0.55 * fres) + 0.16 * fres, 0.0, 1.0);
  }
  vec3 col = mix(base, reflCol, keep);

  // 波峰碎白（克制）
  float crest = smoothstep(0.90, 0.995, 0.5 + 0.5 * sin(p.x * 1.5 - p.y * 1.05 + t * 0.75 + w2 * 0.9));
  col = mix(col, uWhite, crest * 0.16);

  // 阵风：海面碎波纹
  float rip = vnoise(p * 5.2 + vec2(t * 1.5, t * 0.9)) * g;
  col = mix(col, uLight, clamp(rip * 0.34, 0.0, 0.4));
  col = mix(col, uWhite, smoothstep(0.78, 0.95, vnoise(p * 8.0 + vec2(t * 2.2, -t * 1.3))) * g * 0.35);

  // 同心涟漪
  float rg = clamp(ringAt(p * 1.45, t) + ringAt(p * 2.6 + 7.3, t * 1.12 + 2.0), 0.0, 1.0);
  col = mix(col, uWhite, rg * 0.46);

  // 细碎粼光（间歇闪烁、暖金）
  vec2 spg = p * 8.5;
  vec2 sid = floor(spg + vec2(floor(t * 2.0) * 0.618, floor(t * 2.0) * 0.37));
  float sh = hash21(sid);
  vec2 sf = fract(spg + vec2(floor(t * 2.0) * 0.618, floor(t * 2.0) * 0.37)) - 0.5;
  float tw = step(0.935, sh) * smoothstep(0.24, 0.02, max(abs(sf.x), abs(sf.y)));
  float twinkle = 0.55 + 0.45 * sin(t * 6.5 + sh * 40.0);
  col += vec3(1.0, 0.92, 0.70) * tw * twinkle * uSparkle * (1.0 - 0.55 * uCover);
  // 零星太阳反光点（大片掠射）
  vec3 V2 = normalize(uCamPos - vWorld);
  vec3 H = normalize(V2 + normalize(vec3(0.528, 0.776, 0.363)));
  float spec = pow(max(H.y, 0.0), 90.0);
  col += vec3(1.0, 0.95, 0.8) * spec * 0.28 * (1.0 - 0.6 * uCover);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 0.84);
}
`;

const sideVert = /* glsl */`
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const sideFrag = /* glsl */`
precision highp float;
varying vec3 vWorld;
uniform float uTime, uCover;
uniform vec3 uTop, uBot, uLine;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() {
  float grad = clamp((vWorld.y + 3.0) / 3.0, 0.0, 1.0);
  vec3 col = mix(uBot, uTop, pow(grad, 0.75));
  // 水下光斑 / 焦散条纹（缓慢流动）
  vec2 cp = vec2(vWorld.x + vWorld.z, vWorld.y * 2.6);
  float c1 = vnoise(cp * 1.4 + vec2(uTime * 0.22, uTime * 0.16));
  float c2 = vnoise(cp * 2.9 - vec2(uTime * 0.18, -uTime * 0.12));
  float caustic = smoothstep(0.55, 0.85, c1 * 0.6 + c2 * 0.5);
  col = mix(col, uLine, caustic * (0.24 + 0.1 * grad) * (1.0 - 0.4 * uCover));
  // 顶部水线高光 & 底部压深
  float topLine = smoothstep(0.10, 0.0, abs(vWorld.y - 0.0)) * 0.5;
  col = mix(col, vec3(0.96, 1.0, 0.97), topLine);
  col *= 0.92 + 0.08 * grad;
  float alpha = mix(0.72, 0.42, grad) + 0.10 * caustic;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
}
`;

export function createWater(scene, pipeline) {
  const group = new THREE.Group();
  group.name = 'water';
  const WY = BASE.waterY;
  const seabedY = BASE.seabedY;

  // ---------- 水面（色块化倒影 shader） ----------
  const shape = shapeFromPoly(WATER_POLY);
  const surfGeo = new THREE.ShapeGeometry(shape, 24);
  surfGeo.rotateX(-Math.PI / 2);
  surfGeo.translate(0, WY + 0.012, 0);

  const reflection = new ReflectionPass(WY, { scale: 0.5, maxW: 1280 });
  if (pipeline) pipeline.addReflection(reflection);

  const uniforms = {
    tRefl: { value: reflection.rt.texture },
    uTexMatrix: { value: reflection.texMatrix },
    uTime: { value: 0 },
    uGustStart: { value: TIMELINE.GUST_START },
    uGustDur: { value: TIMELINE.GUST_DURATION },
    uGustSpeed: { value: TIMELINE.GUST_SPEED },
    uSparkle: { value: 1 },
    uCover: { value: 0 },
    uHasRefl: { value: pipeline ? 1 : 0 },
    uDebug: { value: 0 },
    uGustOrigin: { value: new THREE.Vector2(TIMELINE.GUST_TRAVEL_ORIGIN[0], TIMELINE.GUST_TRAVEL_ORIGIN[2]) },
    uGustDir: { value: new THREE.Vector2(TIMELINE.GUST_DIR[0], TIMELINE.GUST_DIR[2]) },
    uCamPos: { value: new THREE.Vector3() },
    uBase: { value: srgbVec('#45c8c3') },
    uDeep: { value: srgbVec('#2496ad') },
    uLight: { value: srgbVec('#93e6dc') },
    uWhite: { value: srgbVec('#f4fcf6') },
    uPalDark: { value: srgbVec('#217f97') },
    uPalTeal: { value: srgbVec('#3dbbb7') },
    uPalLight: { value: srgbVec('#8fe1d7') },
    uPalWhite: { value: srgbVec('#f2fbf4') },
    uPalWarm: { value: srgbVec('#ffe7ae') },
  };
  const surface = new THREE.Mesh(surfGeo, new THREE.ShaderMaterial({
    uniforms, vertexShader: waterVert, fragmentShader: waterFrag,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  surface.layers.set(LAYER_MAIN_ONLY);
  surface.renderOrder = 4;
  surface.frustumCulled = false;
  group.add(surface);

  // ---------- 水体剖面（半透明青绿色侧壁） ----------
  {
    const extrude = new THREE.ExtrudeGeometry(shape, { depth: 3.0, bevelEnabled: false, curveSegments: 8 });
    extrude.rotateX(-Math.PI / 2);
    extrude.translate(0, -3.0, 0);
    // 顶/底盖也使用侧壁材质（顶盖被水面覆盖；底盖在底座下方不可见）
    const sideUniforms = {
      uTime: { value: 0 },
      uCover: { value: 0 },
      uTop: { value: srgbVec('#7fdcd4') },
      uBot: { value: srgbVec('#1d6f88') },
      uLine: { value: srgbVec('#d9fff4') },
    };
    const sideMat = new THREE.ShaderMaterial({
      uniforms: sideUniforms, vertexShader: sideVert, fragmentShader: sideFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const invisible = new THREE.MeshBasicMaterial({ visible: false });
    const sides = new THREE.Mesh(extrude, [invisible, sideMat]);
    sides.layers.set(LAYER_MAIN_ONLY);
    sides.renderOrder = 5;
    group.add(sides);
    group.userData.sideUniforms = sideUniforms;
  }

  // ---------- 海床 ----------
  {
    const bedTex = texSeabed(71);
    const bedGeo = new THREE.PlaneGeometry(20, 20, 40, 40);
    bedGeo.rotateX(-Math.PI / 2);
    const pos = bedGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const y = seabedY + 0.12 * Math.sin(x * 0.55 + 0.5) * Math.cos(z * 0.48) + 0.06 * Math.sin(x * 1.4 + z * 1.1);
      pos.setY(i, y);
    }
    bedGeo.computeVertexNormals();
    const bed = new THREE.Mesh(bedGeo, toon(0xffffff, { map: bedTex }));
    bed.receiveShadow = true;
    group.add(bed);
  }

  // ---------- 海床碎石 ----------
  {
    const rnd = mulberry32(505);
    const rockMats = [toon(0x8fb0a6, { flatShading: true }), toon(0x6f9994, { flatShading: true }), toon(0xc8d2bd, { flatShading: true })];
    const buckets = [[], [], []];
    for (let i = 0; i < 46; i++) {
      const x = -4.5 + rnd() * 14.2, z = -9.2 + rnd() * 13.6;
      // 避开船位下方密集区（保留少量）
      const r = 0.07 + rnd() * 0.2;
      const g = new THREE.IcosahedronGeometry(r, 0);
      g.scale(1 + rnd() * 0.6, 0.5 + rnd() * 0.3, 1 + rnd() * 0.5);
      g.applyMatrix4(mat4(x, seabedY + r * 0.25, z, 0, rnd() * 6, 0));
      buckets[i % 3].push(g);
    }
    for (let k = 0; k < 3; k++) {
      const m = mesh(mergeGeos(buckets[k]), rockMats[k], 0, 0, 0, { cast: false });
      group.add(m);
    }
  }

  // ---------- 沉底旧轮胎 ----------
  function addTire(x, y, z, rx, ry, rz, r = 0.42) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);
    const tireMat = toon(0x33414b);
    g.add(mesh(new THREE.TorusGeometry(r, r * 0.36, 9, 20), tireMat, 0, 0, 0));
    g.add(mesh(new THREE.TorusGeometry(r * 0.62, r * 0.14, 6, 16), toon(0x5b7480), 0, 0.02, 0));
    group.add(g);
  }
  addTire(6.75, seabedY + 0.28, -1.35, Math.PI / 2 + 0.12, 0.3, 0.2, 0.44);
  addTire(1.15, seabedY + 0.2, -3.5, Math.PI / 2 - 0.1, 0.9, 0.15, 0.36);

  // ---------- 沉底锚链与旧锚 ----------
  {
    const rust = toon(0x8a5a3c);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.15, seabedY + 0.16, -3.15),
      new THREE.Vector3(-1.9, seabedY + 0.1, -2.85),
      new THREE.Vector3(-2.7, seabedY + 0.12, -2.75),
      new THREE.Vector3(-3.5, seabedY + 0.1, -2.55),
      new THREE.Vector3(-4.25, seabedY + 0.16, -2.35),
    ]);
    const links = [];
    const n = 26;
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(i / (n - 1));
      const t = curve.getTangentAt(i / (n - 1));
      const g = new THREE.TorusGeometry(0.075, 0.026, 6, 10);
      g.scale(1.25, 0.8, 1);
      g.rotateX(Math.PI / 2);
      if (i % 2) g.rotateY(Math.PI / 2);
      g.rotateY(Math.atan2(t.x, t.z));
      g.translate(p.x, p.y, p.z);
      links.push(g);
    }
    group.add(mesh(mergeGeos(links), rust, 0, 0, 0, { cast: false }));
    // 旧锚
    const anchor = new THREE.Group();
    anchor.position.set(-0.95, seabedY + 0.14, -3.2);
    anchor.rotation.set(0.15, 0.7, 1.25);
    anchor.add(boxM(0.1, 0.86, 0.07, rust, 0, 0, 0));
    anchor.add(mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), rust, 0, 0.5, 0));
    for (const s of [-1, 1]) {
      const fluke = mesh(new THREE.TorusGeometry(0.26, 0.05, 6, 10, Math.PI * 0.8), rust, 0, -0.32, 0);
      fluke.rotation.set(0, s > 0 ? 0 : Math.PI, -0.4);
      fluke.position.x = s * 0.16;
      anchor.add(fluke);
    }
    group.add(anchor);
  }

  // ---------- 海草（随水摆动） ----------
  const kelpUniforms = { uTime: { value: 0 } };
  function makeKelpMat(color) {
    const m = toon(color, { side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = kelpUniforms.uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float sw = clamp(position.y / 1.3, 0.0, 1.0);
         float ph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3;
         transformed.x += sin(uTime * 1.05 + ph + position.y * 2.1) * 0.17 * sw * sw;
         transformed.z += cos(uTime * 0.85 + ph * 1.3 + position.y * 1.8) * 0.13 * sw * sw;`
      );
    };
    m.customProgramCacheKey = () => 'kelp' + color;
    return m;
  }
  const kelpMats = [makeKelpMat(0x4aa377), makeKelpMat(0x6fc08a), makeKelpMat(0x378c70)];
  function ribbonGeo(h, w, bend, rnd) {
    const seg = 7;
    const g = new THREE.PlaneGeometry(w, h, 1, seg);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + h / 2; // 0..h
      const k = y / h;
      pos.setX(i, pos.getX(i) * (1.0 - 0.8 * k));
      pos.setZ(i, Math.sin(k * 3.0 + rnd * 3) * bend * k);
      pos.setY(i, y);
    }
    g.computeVertexNormals();
    return g;
  }
  function addKelpCluster(x, z, baseY, count, hMin, hMax, spread, seed) {
    const rnd = mulberry32(seed);
    const buckets = [[], [], []];
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.28, r = rnd() * spread;
      const h = lerp(hMin, hMax, rnd());
      const g = ribbonGeo(h, 0.1 + rnd() * 0.06, 0.12 + rnd() * 0.16, rnd());
      g.applyMatrix4(mat4(x + Math.cos(a) * r, baseY, z + Math.sin(a) * r, 0.12 * (rnd() - 0.5), rnd() * 6.28, 0.1 * (rnd() - 0.5)));
      buckets[i % 3].push(g);
    }
    for (let k = 0; k < 3; k++) {
      if (!buckets[k].length) continue;
      group.add(mesh(mergeGeos(buckets[k]), kelpMats[k], 0, 0, 0, { cast: false }));
    }
  }
  // 海床上的海草丛
  addKelpCluster(7.35, 0.5, seabedY + 0.08, 14, 0.5, 1.15, 0.3, 91);
  addKelpCluster(5.35, -2.4, seabedY + 0.08, 12, 0.45, 1.05, 0.26, 92);
  addKelpCluster(-2.5, -3.75, seabedY + 0.08, 14, 0.5, 1.15, 0.32, 93);
  addKelpCluster(2.35, -4.7, seabedY + 0.08, 12, 0.45, 1.0, 0.28, 94);
  addKelpCluster(8.75, -3.4, seabedY + 0.08, 13, 0.5, 1.1, 0.28, 95);
  addKelpCluster(-3.85, -0.9, seabedY + 0.08, 11, 0.4, 0.9, 0.24, 96);
  addKelpCluster(0.55, -6.6, seabedY + 0.08, 13, 0.5, 1.1, 0.3, 97);
  addKelpCluster(3.6, -2.6, seabedY + 0.08, 10, 0.4, 0.9, 0.24, 98);
  // 岸壁底部附着的海藻（随水轻摆）
  addKelpCluster(-4.86, 0.9, -0.25, 7, 0.35, 0.7, 0.24, 101);
  addKelpCluster(-4.86, 2.9, -0.3, 7, 0.35, 0.72, 0.22, 102);
  addKelpCluster(7.55, 3.86, -0.3, 7, 0.32, 0.66, 0.24, 103);
  addKelpCluster(9.4, 2.95, -0.3, 6, 0.32, 0.66, 0.2, 104);
  addKelpCluster(-6.36, -7.2, -0.35, 6, 0.3, 0.6, 0.2, 105);

  // ---------- 鱼群（InstancedMesh） ----------
  const FISH_COUNT = 23;
  const fishGeo = (() => {
    const body = new THREE.SphereGeometry(1, 10, 8);
    body.scale(0.16, 0.055, 0.042);
    body.translate(-0.01, 0, 0);
    const tail = new THREE.ConeGeometry(0.062, 0.15, 4);
    tail.rotateZ(Math.PI / 2);
    tail.scale(1, 1, 0.35);
    tail.translate(-0.2, 0, 0);
    const fin = new THREE.ConeGeometry(0.03, 0.09, 4);
    fin.scale(1, 1, 0.3);
    fin.translate(0.01, 0.065, 0);
    return mergeGeos([body, tail, fin]);
  })();
  const fishMat = toon(0x8fd6e6);
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, FISH_COUNT);
  fishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fishMesh.frustumCulled = false;
  fishMesh.castShadow = false; fishMesh.receiveShadow = false;
  group.add(fishMesh);
  const schools = [
    { cx: 7.25, cy: -1.35, cz: -0.55, rx: 1.15, rz: 0.85, speed: 0.21, phase: 0.3, n: 8, scatter: 0 },
    { cx: 0.9, cy: -1.65, cz: -3.9, rx: 1.55, rz: 1.35, speed: 0.16, phase: 2.2, n: 8, scatter: 0 },
    { cx: -2.5, cy: -1.75, cz: -1.5, rx: 1.05, rz: 1.45, speed: 0.18, phase: 4.1, n: 7, scatter: 0 },
  ];
  const dummy = new THREE.Object3D();
  function fishPos(s, j, t, out) {
    const a = s.phase + t * s.speed + (j / s.n) * Math.PI * 2;
    const wob = 0.18 * Math.sin(t * 0.9 + j * 1.7);
    let x = s.cx + Math.cos(a) * (s.rx + wob);
    let z = s.cz + Math.sin(a) * (s.rz + wob * 0.7);
    let y = s.cy + 0.16 * Math.sin(a * 1.3 + j * 0.9 + t * 0.4);
    // 散开：沿各自径向向外逃散并下沉
    const sc = s.scatter;
    const ox = x - s.cx, oz = z - s.cz;
    const ol = Math.hypot(ox, oz) || 1;
    x += (ox / ol) * sc * 1.0 + Math.sin(j * 2.1) * sc * 0.35;
    z += (oz / ol) * sc * 1.0 + Math.cos(j * 1.7) * sc * 0.35;
    y -= sc * (0.28 + 0.1 * Math.sin(j));
    out.set(x, y, z);
    return out;
  }
  const _fp = new THREE.Vector3(), _fp2 = new THREE.Vector3();
  let fishIndex = 0;
  function updateFish(t, camera, dt) {
    for (const s of schools) {
      // 镜头靠近时散开，稍后聚拢
      let target = 0;
      if (camera) {
        const d = Math.hypot(camera.position.x - s.cx, camera.position.y - s.cy, camera.position.z - s.cz);
        target = d < 3.6 ? 1 : 0;
      }
      s.scatter = damp(s.scatter, target, target > s.scatter ? 6.5 : 0.42, dt);
    }
    fishIndex = 0;
    for (const s of schools) {
      for (let j = 0; j < s.n; j++) {
        fishPos(s, j, t, _fp);
        fishPos(s, j, t + 0.08, _fp2);
        const dx = _fp2.x - _fp.x, dz = _fp2.z - _fp.z;
        const yaw = Math.atan2(-dz, dx);
        dummy.position.copy(_fp);
        dummy.rotation.set(Math.sin(t * 2.0 + j) * 0.08, yaw, Math.sin(t * 1.6 + j * 1.3) * 0.14);
        const sc = 1.25 + 0.18 * Math.sin(j * 3.1);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        fishMesh.setMatrixAt(fishIndex++, dummy.matrix);
      }
    }
    fishMesh.instanceMatrix.needsUpdate = true;
  }

  function update(t, camera, dt = 0.016) {
    uniforms.uTime.value = t;
    if (camera) uniforms.uCamPos.value.copy(camera.position);
    const k = Math.floor((t - TIMELINE.GUST_START) / TIMELINE.GUST_PERIOD);
    uniforms.uGustStart.value = TIMELINE.GUST_START + Math.max(0, k) * TIMELINE.GUST_PERIOD;
    if (!camera && k < 0) uniforms.uGustStart.value = TIMELINE.GUST_START;
    const cover = cloudCover(t);
    uniforms.uCover.value = cover;
    uniforms.uSparkle.value = 1.0 - 0.25 * cover;
    kelpUniforms.uTime.value = t;
    const su = group.userData.sideUniforms;
    su.uTime.value = t; su.uCover.value = cover;
    updateFish(t, camera, dt);
  }

  scene.add(group);
  return { group, surface, uniforms, reflection, update, schools, fishMesh };
}